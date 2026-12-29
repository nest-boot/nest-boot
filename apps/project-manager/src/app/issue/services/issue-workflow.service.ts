import {
  can,
  type Workspace,
  WorkspaceMember,
  WorkspaceMemberType,
} from '@nest-boot/auth';
import { RequestContext } from '@nest-boot/request-context';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';

import type { IssueCountArgs } from '../dtos/issue-count.args.js';
import type { IssueCreateInput } from '../dtos/issue-create.input.js';
import { Cycle } from '../entities/cycle.entity.js';
import { Issue } from '../entities/issue.entity.js';
import { WorkspaceSettingsRepository } from '../repositories/workspace-settings.repository.js';
import { issuesWhere } from '../utils/issues-where.util.js';

@Injectable()
export class IssueWorkflowService {
  constructor(
    private readonly workspaceSettingsRepository: WorkspaceSettingsRepository,
    private readonly issueStatusService: IssueStatusService,
  ) {}

  async workflowSettings(workspace: Workspace | null, parentId: string) {
    if (workspace?.id !== parentId) {
      return null;
    }
    const cycles = can('read', Cycle);
    const issues = can('read', Issue);
    if (!cycles && !issues) {
      return null;
    }
    const settings = await this.workspaceSettingsRepository.findOne(
      { workspace: parentId },
      { fields: ['cyclesEnabled', 'triageEnabled', 'triageRequirePriority'] },
    );
    return {
      cyclesEnabled: cycles && !!settings?.cyclesEnabled,
      triageEnabled: issues && !!settings?.triageEnabled,
      triageRequirePriority: issues && !!settings?.triageRequirePriority,
    };
  }

  async requireTriage(workspace: string) {
    const settings = await this.workspaceSettingsRepository.findOne({
      workspace,
    });
    if (!settings?.triageEnabled) {
      throw new ConflictException('Triage is disabled');
    }
    return settings;
  }

  async where(workspace: Workspace | null, args: IssueCountArgs) {
    const { id } = requireWorkspace(workspace);
    if (
      args.triage &&
      !(await this.workspaceSettingsRepository.findOne({ workspace: id }))
        ?.triageEnabled
    ) {
      return { workspace: id, id: { $in: [] } };
    }
    return issuesWhere(workspace, args);
  }

  async resolveStatus(
    workspace: string,
    {
      statusId,
      cycleId,
      priority,
    }: Pick<IssueCreateInput, 'statusId' | 'cycleId' | 'priority'>,
    issue?: Issue,
  ) {
    const current = issue?.status.getEntity();
    if (current && statusId === undefined && !cycleId) {
      return current;
    }
    const settings = await this.workspaceSettingsRepository.findOne({
      workspace,
    });
    if (
      !current &&
      !statusId &&
      !cycleId &&
      settings?.triageEnabled &&
      RequestContext.get(WorkspaceMember)?.type !== WorkspaceMemberType.USER
    ) {
      return await this.issueStatusService.requireFirst(
        workspace,
        IssueStatusType.TRIAGE,
      );
    }
    const next = await this.issueStatusService.resolveForIssue(
      workspace,
      statusId,
      cycleId,
      settings?.triageEnabled ?? false,
      current,
      settings?.defaultIssueStatus?.id,
    );
    if (
      settings?.triageEnabled &&
      settings.triageRequirePriority &&
      current?.type === IssueStatusType.TRIAGE &&
      next.type !== IssueStatusType.TRIAGE &&
      next.type !== IssueStatusType.CANCELED &&
      (priority === undefined ? issue?.priority : priority) == null
    ) {
      throw new BadRequestException(
        'Choose a priority before accepting this issue',
      );
    }
    return next;
  }
}
