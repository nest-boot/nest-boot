import { LockMode, ref } from '@mikro-orm/core';
import {
  authorize,
  type Workspace,
  WorkspaceRepository,
} from '@nest-boot/auth';
import { BadRequestException, Injectable } from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';
import { assignedCycle } from '@/app/issue-status/utils/assigned-cycle.util.js';

import { Cycle } from '../entities/cycle.entity.js';
import type { Issue } from '../entities/issue.entity.js';
import { CycleRepository } from '../repositories/cycle.repository.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { WorkspaceSettingsRepository } from '../repositories/workspace-settings.repository.js';
import { cycleDate } from '../utils/cycle-date.util.js';
import { resolveIssueLifecycleTimestamps } from '../utils/resolve-issue-lifecycle-timestamps.util.js';

const activeTypes = [IssueStatusType.UNSTARTED, IssueStatusType.STARTED];

@Injectable()
export class CycleAssignmentService {
  constructor(
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly cycleRepository: CycleRepository,
    private readonly workspaceSettingsRepository: WorkspaceSettingsRepository,
    private readonly issueRepository: IssueRepository,
    private readonly issueStatusService: IssueStatusService,
  ) {}

  // Take the shared lock before issue locks. A concurrent settings change either
  // includes this write in its backfill or completes before we read the rules.
  async lockSchedule(workspaceId: string) {
    await this.workspaceRepository.findOneOrFail(workspaceId, {
      fields: ['id'],
      lockMode: LockMode.PESSIMISTIC_READ,
    });
  }

  async resolve(
    workspace: Workspace,
    type: IssueStatusType,
    cycleId?: string | null,
    issue?: Issue,
  ) {
    const previousStatus = issue?.status.getEntity().type;
    let selected = cycleId === undefined ? (issue?.cycle ?? null) : null;
    if (cycleId !== undefined) {
      authorize('read', Cycle);
      if (cycleId) {
        const cycle = await this.cycleRepository.findOne({
          workspace: workspace.id,
          id: cycleId,
          archivedAt: null,
        });
        if (!cycle) {
          throw new BadRequestException(
            'Cycle is unavailable in this workspace',
          );
        }
        selected = ref(cycle);
      }
    }

    if (type === IssueStatusType.BACKLOG) {
      return null;
    }
    // A manual edit or restore keeps its chosen period. Only unscheduled
    // active work can need the workspace requirement on restore.
    const sameStatus = previousStatus === type;
    if (
      sameStatus &&
      (cycleId !== undefined || selected || !activeTypes.includes(type))
    ) {
      return selected;
    }
    const settings = await this.workspaceSettingsRepository.findOne({
      workspace: workspace.id,
    });
    if (
      !settings?.cyclesEnabled ||
      (sameStatus && !settings.cycleLockToActive)
    ) {
      return selected;
    }
    const today = cycleDate(workspace.timezone).format('YYYY-MM-DD');
    const period = await selected?.loadOrFail();
    const available = await this.cycleRepository.findOne(
      {
        workspace: workspace.id,
        archivedAt: null,
        closedAt: null,
        endDate: { $gte: today },
      },
      { orderBy: { number: 'asc' } },
    );
    const id = assignedCycle({
      status: type,
      settings,
      selected: period && {
        id: period.id,
        isPast: !!period.closedAt || period.endDate < today,
        isFuture: period.startDate > today,
      },
      current:
        available && available.startDate <= today ? available.id : undefined,
      next: available?.id,
    });
    return id ? this.cycleRepository.getReference(id, { wrapped: true }) : null;
  }

  async applyActiveLock(
    workspace: Workspace,
    pending: Cycle[],
    moveToBacklog: boolean,
  ) {
    const now = new Date();
    const today = cycleDate(workspace.timezone, now).format('YYYY-MM-DD');
    const cycle = pending.find((period) => period.endDate >= today);
    const backlog = moveToBacklog
      ? await this.issueStatusService.requireFirst(
          workspace.id,
          IssueStatusType.BACKLOG,
        )
      : null;
    if (!backlog && !cycle) {
      return;
    }
    const issues = await this.issueRepository.find(
      {
        workspace: workspace.id,
        cycle: null,
        archivedAt: null,
        trashedAt: null,
        status: { type: { $in: activeTypes } },
      },
      {
        orderBy: { id: 'asc' },
        lockMode: LockMode.PESSIMISTIC_WRITE,
      },
    );
    if (!issues.length) {
      return;
    }
    const actor = getAuditActor();
    for (const issue of issues) {
      authorize('update', issue);
      if (backlog) {
        this.issueRepository.assign(issue, {
          status: backlog,
          ...resolveIssueLifecycleTimestamps(backlog.type, issue, now),
        });
      } else if (cycle) {
        issue.cycle = ref(cycle);
      }
      issue.lastModifiedAt = now;
      issue.lastModifiedBy = actor;
    }
  }

  async detach(workspace: string, cycles: Cycle[]) {
    if (!cycles.length) {
      return;
    }
    const issues = await this.issueRepository.find(
      {
        workspace,
        cycle: { $in: cycles.map(({ id }) => id) },
      },
      { orderBy: { id: 'asc' }, lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    const actor = getAuditActor();
    const now = new Date();
    for (const issue of issues) {
      authorize('update', issue);
      issue.cycle = null;
      issue.lastModifiedAt = now;
      issue.lastModifiedBy = actor;
    }
  }

  async rollForward(
    id: string,
    expired: Cycle[],
    target: Cycle,
    now: Date,
    manual = false,
  ) {
    if (!expired.length) {
      return;
    }
    const issues = await this.issueRepository.find(
      {
        workspace: id,
        cycle: { $in: expired.map((cycle) => cycle.id) },
        archivedAt: null,
        trashedAt: null,
        status: { type: { $in: activeTypes } },
      },
      {
        orderBy: { id: 'asc' },
        lockMode: LockMode.PESSIMISTIC_WRITE,
      },
    );
    const actor = manual ? getAuditActor() : null;
    for (const issue of issues) {
      if (manual) {
        authorize('update', issue);
      }
      issue.cycle = ref(target);
      issue.lastModifiedAt = now;
      issue.lastModifiedBy = actor;
    }
  }
}
