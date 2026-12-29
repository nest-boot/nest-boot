import {
  authorize,
  can,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
  WorkspaceMemberRepository,
  WorkspaceMemberStatus,
  WorkspaceMemberType,
} from '@nest-boot/auth';
import { RequestContext } from '@nest-boot/request-context';
import { Injectable, NotFoundException } from '@nestjs/common';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';

import { IssueConnection } from '../dtos/issue.connection.js';
import type { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import { Cycle } from '../entities/cycle.entity.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueHistory } from '../entities/issue-history.entity.js';
import type { CycleScope } from '../interfaces/cycle-scope.interface.js';
import { CycleRepository } from '../repositories/cycle.repository.js';
import { WorkspaceSettingsRepository } from '../repositories/workspace-settings.repository.js';
import { addCycleDays } from '../utils/add-cycle-days.util.js';
import { cycleDate } from '../utils/cycle-date.util.js';
import { prepareIssueArgs } from '../utils/prepare-issue-args.util.js';
import { IssueWorkflowService } from './issue-workflow.service.js';

/**
 * Shares in-flight sibling reads without caching across serial mutations.
 * @template T - Read result.
 * @param key - Aggregate name or cycle ID for a daily series.
 * @param read - Query to run for the first caller.
 * @returns The result shared by concurrent callers.
 */
async function shareRead<T>(key: string, read: () => Promise<T>): Promise<T> {
  const slot = 'cycle-report:' + key;
  const pending = RequestContext.get<Promise<T>>(slot);
  if (pending) {
    return await pending;
  }
  const result = read();
  RequestContext.set(slot, result);
  try {
    return await result;
  } finally {
    RequestContext.delete(slot);
  }
}

@Injectable()
export class CycleReportService {
  constructor(
    private readonly issueWorkflowService: IssueWorkflowService,
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
    private readonly cycleRepository: CycleRepository,
    private readonly workspaceSettingsRepository: WorkspaceSettingsRepository,
  ) {}

  async defaultWeight(workspace: Workspace | null, cycle: Cycle) {
    const { id } = this.check(workspace, cycle);
    return await shareRead('weight', () =>
      this.workspaceSettingsRepository.defaultWeight(id),
    );
  }

  private check(workspace: Workspace | null, cycle: Cycle) {
    const current = requireWorkspace(workspace);
    if (current.id !== cycle.workspace.id) {
      throw new NotFoundException('Cycle not found');
    }
    authorize('read', Cycle);
    authorize('read', Issue);
    return current;
  }

  private async atClose(workspace: Workspace | null, cycle: Cycle) {
    return await shareRead('close:' + cycle.id, async () => {
      const weight = await this.defaultWeight(workspace, cycle);
      return await this.cycleRepository.atClose(cycle, weight);
    });
  }

  @PreAuthorize('read', Issue)
  async issues(
    workspace: Workspace | null,
    cycle: Cycle,
    args: IssueConnectionArgs,
    atClose = false,
  ) {
    this.check(workspace, cycle);
    if (atClose) {
      authorize('read', IssueHistory);
    }
    const prepared = prepareIssueArgs(args);
    return await IssueConnection.find(prepared, {
      where: {
        $and: [
          await this.issueWorkflowService.where(workspace, prepared),
          atClose
            ? {
                id: {
                  $in: cycle.closedAt
                    ? (await this.atClose(workspace, cycle)).unfinished
                    : [],
                },
              }
            : { cycle: cycle.id },
        ],
      },
    });
  }

  async scope(workspace: Workspace | null, cycle: Cycle): Promise<CycleScope> {
    const { id } = this.check(workspace, cycle);
    authorize('read', IssueStatus);
    if (cycle.closedAt) {
      return await this.atClose(workspace, cycle);
    }
    const totals = await shareRead('scope', async () => {
      const weight = await this.defaultWeight(workspace, cycle);
      return await this.cycleRepository.totals(id, weight);
    });
    return (
      totals.get(cycle.id) ?? {
        count: 0,
        startedCount: 0,
        scope: 0,
        done: 0,
        started: 0,
        completed: 0,
      }
    );
  }

  @PreAuthorize('read', IssueHistory)
  async capacity(workspace: Workspace | null, cycle: Cycle) {
    const { id, timezone } = this.check(workspace, cycle);
    authorize('read', IssueStatus);
    if (
      cycle.closedAt ||
      cycle.archivedAt ||
      cycle.startDate <= cycleDate(timezone).format('YYYY-MM-DD')
    ) {
      return null;
    }
    const recent = await shareRead('capacity', async () => {
      const periods = await this.cycleRepository.find(
        { workspace: id, archivedAt: null, closedAt: { $ne: null } },
        { orderBy: { number: 'desc' }, limit: 3 },
      );
      return await Promise.all(
        periods.map(
          async (period) => (await this.atClose(workspace, period)).done,
        ),
      );
    });
    if (recent.length) {
      return {
        units: recent.reduce((a, b) => a + b, 0) / recent.length,
        fromMembers: false,
      };
    }
    if (!can('read', WorkspaceMember)) {
      return null;
    }
    const members = await shareRead('members', () =>
      this.workspaceMemberRepository.count({
        workspace: id,
        status: WorkspaceMemberStatus.ACTIVE,
        type: WorkspaceMemberType.USER,
      }),
    );
    // Budget five units per active user per scheduled week without comparable history.
    return {
      units: members * 5 * cycle.durationWeeks,
      fromMembers: true,
    };
  }

  @PreAuthorize('read', IssueHistory)
  async history(workspace: Workspace | null, cycle: Cycle) {
    const { timezone } = this.check(workspace, cycle);
    authorize('read', IssueStatus);
    const today = cycleDate(timezone).format('YYYY-MM-DD');
    const until = cycle.closedAt
      ? cycle.endDate
      : today > cycle.endDate
        ? addCycleDays(cycle.endDate, 1)
        : today;
    return await shareRead(cycle.id, async () => {
      const weight = await this.defaultWeight(workspace, cycle);
      const days =
        until > cycle.startDate
          ? await this.cycleRepository.daily(cycle, timezone, until, weight)
          : [];
      if (cycle.closedAt) {
        days.push(await this.atClose(workspace, cycle));
      }
      return days;
    });
  }
}
