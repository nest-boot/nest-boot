import { EntityManager } from '@mikro-orm/core';
import type { Workspace } from '@nest-boot/auth';
import { Injectable } from '@nestjs/common';

import type { CyclesEnableInput } from '../dtos/cycles-enable.input.js';
import type { Cycle } from '../entities/cycle.entity.js';
import type { WorkspaceSettings } from '../entities/workspace-settings.entity.js';
import { CycleRepository } from '../repositories/cycle.repository.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { addCycleDays } from '../utils/add-cycle-days.util.js';
import { cycleDate } from '../utils/cycle-date.util.js';
import { cycleEndInstant } from '../utils/cycle-end-instant.util.js';
import { nextCycleName } from '../utils/next-cycle-name.util.js';
import { nextCycleStart } from '../utils/next-cycle-start.util.js';
import { CycleAssignmentService } from './cycle-assignment.service.js';

// Call inside the owning workspace's write transaction, in cycle number order.
@Injectable()
export class CycleScheduleService {
  constructor(
    private readonly cycleAssignmentService: CycleAssignmentService,
    private readonly em: EntityManager,
    private readonly cycleRepository: CycleRepository,
    private readonly issueRepository: IssueRepository,
  ) {}

  async first(workspace: Workspace, input: CyclesEnableInput) {
    const latest = await this.cycleRepository.findOne(
      { workspace: workspace.id },
      { orderBy: { number: 'desc' } },
    );
    const cycle = this.createCycle(
      workspace.id,
      (latest?.number ?? 0) + 1,
      input,
    );
    await this.start(workspace, cycle, new Date(), true);
    return cycle;
  }

  close(cycle: Cycle, timezone: string, now: Date) {
    cycle.closedAt = cycleEndInstant(
      { endDate: cycle.endDate, closedAt: now },
      timezone,
    );
  }

  async start(workspace: Workspace, target: Cycle, now: Date, manual: boolean) {
    const { id, timezone } = workspace;
    const midnight = cycleDate(timezone, target.startDate).toDate();
    if (target.startedAt || midnight > now) {
      return;
    }
    // The last actual start bounds the transfer, including periods missed
    // during downtime. A retry cannot pick up later edits to older cycles.
    const last = await this.cycleRepository.findOne(
      {
        workspace: id,
        number: { $lt: target.number },
        startedAt: { $ne: null },
      },
      { orderBy: { number: 'desc' } },
    );
    const sources = await this.cycleRepository.find({
      workspace: id,
      archivedAt: null,
      number: { $gte: last?.number ?? 1, $lt: target.number },
    });
    target.startedAt = midnight;
    for (const source of sources) {
      if (!source.closedAt) {
        if (source.endDate >= target.startDate) {
          source.endDate = addCycleDays(target.startDate, -1);
        }
        this.close(source, timezone, now);
      }
      if (source.closedAt && source.closedAt > target.startedAt) {
        target.startedAt = source.closedAt;
      }
    }
    await this.cycleAssignmentService.rollForward(
      id,
      sources,
      target,
      now,
      manual,
    );
  }

  async trim(pending: Cycle[], settings: WorkspaceSettings, today: string) {
    const first = pending.findIndex((cycle) => cycle.startDate > today);
    if (first < 0) {
      return;
    }
    const limit = first + settings.upcomingCycleCount;
    const excess = pending.slice(limit);
    if (!excess.length) {
      return;
    }
    // Keep a continuous sequence through the last assigned cycle, including archived work.
    const last = await this.issueRepository.findOne(
      {
        workspace: pending[0].workspace.id,
        cycle: { $in: excess.map((cycle) => cycle.id) },
      },
      { fields: ['cycle'], orderBy: { cycle: { number: 'desc' } } },
    );
    const keep = last
      ? pending.findIndex((c) => c.id === last.cycle?.id) + 1
      : limit;
    for (const removed of pending.splice(keep)) {
      this.em.remove(removed);
    }
  }

  replan(pending: Cycle[], settings: WorkspaceSettings, today: string) {
    let previous: Cycle | undefined;
    for (const cycle of pending) {
      if (cycle.endDate >= today) {
        if (cycle.startDate > today) {
          const earliest = previous
            ? addCycleDays(previous.endDate, 1 + settings.cycleCooldownTime * 7)
            : today;
          cycle.startDate = nextCycleStart(
            earliest <= today ? addCycleDays(today, 1) : earliest,
            settings.cycleStartDay,
          );
        }
        cycle.durationWeeks = settings.cycleDuration;
        const anchor = nextCycleStart(cycle.startDate, settings.cycleStartDay);
        const end = addCycleDays(anchor, settings.cycleDuration * 7 - 1);
        cycle.endDate =
          end < today
            ? addCycleDays(
                nextCycleStart(addCycleDays(today, 1), settings.cycleStartDay),
                -1,
              )
            : end;
      }
      previous = cycle;
    }
  }

  async plan(
    pending: Cycle[],
    settings: WorkspaceSettings,
    today: string,
  ): Promise<void> {
    const anchor = pending.at(-1);
    if (!anchor) {
      return;
    }
    let remaining =
      settings.upcomingCycleCount -
      pending.filter((cycle) => cycle.startDate > today).length;
    if (remaining <= 0) {
      return;
    }
    const latest = await this.cycleRepository.findOne(
      { workspace: anchor.workspace.id, archivedAt: { $ne: null } },
      { orderBy: { number: 'desc' } },
    );
    let number = Math.max(anchor.number, latest?.number ?? 0);
    while (remaining > 0) {
      const previous = pending.at(-1) ?? anchor;
      const earliest = addCycleDays(
        previous.endDate,
        1 + settings.cycleCooldownTime * 7,
      );
      const next = this.createCycle(previous.workspace.id, ++number, {
        startDate: nextCycleStart(earliest, settings.cycleStartDay),
        durationWeeks: settings.cycleDuration,
      });
      next.name = nextCycleName(previous.name);
      pending.push(next);
      if (next.startDate > today) {
        remaining--;
      }
    }
  }

  private createCycle(
    workspace: string,
    number: number,
    { startDate, durationWeeks }: CyclesEnableInput,
  ): Cycle {
    const cycle = this.cycleRepository.create({
      workspace,
      number,
      durationWeeks,
      startDate,
      endDate: addCycleDays(startDate, durationWeeks * 7 - 1),
    });
    this.em.persist(cycle);
    return cycle;
  }
}
