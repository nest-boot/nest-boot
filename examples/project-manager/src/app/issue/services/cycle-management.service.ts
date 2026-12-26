import { EntityManager } from '@mikro-orm/core';
import { PreAuthorize, type Workspace } from '@nest-boot/auth';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

import type { CycleShiftAllInput } from '../dtos/cycle-shift-all.input.js';
import type { CycleUpdateInput } from '../dtos/cycle-update.input.js';
import { Cycle } from '../entities/cycle.entity.js';
import { CycleRepository } from '../repositories/cycle.repository.js';
import { WorkspaceSettingsRepository } from '../repositories/workspace-settings.repository.js';
import { addCycleDays } from '../utils/add-cycle-days.util.js';
import { cycleDate } from '../utils/cycle-date.util.js';
import {
  nextCycleName,
  numberedCyclePattern,
} from '../utils/next-cycle-name.util.js';
import { CycleService } from './cycle.service.js';
import { CycleAssignmentService } from './cycle-assignment.service.js';
import { CycleScheduleService } from './cycle-schedule.service.js';

@Injectable()
export class CycleManagementService {
  constructor(
    private readonly em: EntityManager,
    private readonly cycleService: CycleService,
    private readonly cycleAssignmentService: CycleAssignmentService,
    private readonly cycleScheduleService: CycleScheduleService,
    private readonly cycleRepository: CycleRepository,
    private readonly workspaceSettingsRepository: WorkspaceSettingsRepository,
  ) {}

  @PreAuthorize('write', Cycle)
  async shift(
    workspace: Workspace | null,
    { id, daysToShift }: CycleShiftAllInput,
  ) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const locked = await this.cycleService.lock(current.id);
      const today = cycleDate(locked.timezone).format('YYYY-MM-DD');
      const periods = await this.cycleRepository.find(
        { workspace: locked.id, archivedAt: null, closedAt: null },
        { orderBy: { number: 'asc' } },
      );
      const index = periods.findIndex((c) => c.id === id);
      const first = periods[index];
      if (!first || first.startDate <= today) {
        throw new BadRequestException('Choose an upcoming cycle');
      }
      const start = addCycleDays(first.startDate, daysToShift);
      if (start < today || (index > 0 && start <= periods[index - 1].endDate)) {
        throw new BadRequestException(
          'Shift would overlap a previous cycle or start in the past',
        );
      }
      if (start === today) {
        await this.activate(locked, periods, index, today);
      }
      for (const period of periods.slice(index)) {
        period.startDate =
          period === first
            ? start
            : addCycleDays(period.startDate, daysToShift);
        period.endDate = addCycleDays(period.endDate, daysToShift);
      }
      const settings = await this.workspaceSettingsRepository.findOneOrFail({
        workspace: locked.id,
      });
      settings.cycleStartDay = new Date(start).getUTCDay();
      return first;
    });
  }

  @PreAuthorize('write', Cycle)
  async archive(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const locked = await this.cycleService.lock(current.id);
      const cycle = await this.cycleRepository.findOneOrFail({
        workspace: locked.id,
        id,
        archivedAt: null,
      });
      await this.cycleAssignmentService.detach(locked.id, [cycle]);
      cycle.archivedAt = new Date();
      return cycle;
    });
  }

  @PreAuthorize('write', Cycle)
  async change(
    workspace: Workspace | null,
    id: string,
    action: CycleUpdateInput | 'end' | 'start',
  ) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const locked = await this.cycleService.lock(current.id);
      const today = cycleDate(locked.timezone).format('YYYY-MM-DD');
      const cycle = await this.cycleRepository.findOneOrFail({
        workspace: locked.id,
        id,
        archivedAt: null,
      });
      if (typeof action !== 'string') {
        if (action.name !== undefined && action.name !== cycle.name) {
          cycle.name = action.name;
          if (cycle.name && numberedCyclePattern.test(cycle.name)) {
            await this.renameFollowing(cycle, today);
          }
        }
        if (action.description !== undefined) {
          cycle.description = action.description;
        }
        if (action.startDate === undefined && action.endDate === undefined) {
          return cycle;
        }
      }
      const pending = await this.cycleRepository.find(
        { workspace: locked.id, archivedAt: null, closedAt: null },
        { orderBy: { number: 'asc' } },
      );
      const index = pending.findIndex((item) => item.id === id);
      if (index < 0) {
        throw new ConflictException('This cycle is closed');
      }
      if (action === 'end') {
        if (cycle.startDate > today || cycle.endDate < today) {
          throw new ConflictException('Only an active cycle can end today');
        }
        cycle.endDate = today;
      } else if (action === 'start') {
        await this.activate(locked, pending, index, today);
      } else {
        const start = action.startDate ?? cycle.startDate;
        const end = action.endDate ?? cycle.endDate;
        const previous = pending[index - 1];
        const next = pending[index + 1];
        if (
          cycle.endDate < today ||
          end < today ||
          (action.startDate !== undefined &&
            (cycle.startDate <= today || start < today)) ||
          start > end ||
          (previous &&
            action.startDate !== undefined &&
            start < addCycleDays(previous.startDate, 2)) ||
          (next && end >= next.endDate)
        ) {
          throw new BadRequestException(
            'Choose dates from today onward and leave at least two days after the previous start',
          );
        }
        if (action.startDate === today) {
          await this.activate(locked, pending, index, today);
        } else if (previous && previous.endDate >= start) {
          previous.endDate = addCycleDays(start, -1);
        }
        cycle.startDate = start;
        cycle.endDate = end;
        if (next && next.startDate <= end) {
          next.startDate = addCycleDays(end, 1);
        }
      }
      return cycle;
    });
  }

  private async renameFollowing(cycle: Cycle, today: string) {
    const following = await this.cycleRepository.find(
      {
        workspace: cycle.workspace.id,
        archivedAt: null,
        closedAt: null,
        number: { $gt: cycle.number },
        startDate: { $gt: today },
      },
      { orderBy: { number: 'asc' } },
    );
    let previous = cycle.name;
    for (const period of following) {
      const name = nextCycleName(previous, period.name);
      if (name) {
        period.name = name;
        previous = name;
      }
    }
  }

  private async activate(
    locked: Workspace,
    pending: Cycle[],
    index: number,
    today: string,
  ) {
    const cycle = pending[index];
    const { id } = cycle;
    if (pending.find((item) => item.startDate > today)?.id !== id) {
      throw new ConflictException('Only the next cycle can start today');
    }
    if (
      await this.cycleRepository.findOne({
        workspace: locked.id,
        archivedAt: null,
        startDate: today,
      })
    ) {
      throw new ConflictException('A cycle already started today');
    }
    cycle.startDate = today;
    await this.cycleScheduleService.start(locked, cycle, new Date(), true);
  }
}
