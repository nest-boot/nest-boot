import { PreAuthorize } from '@nest-boot/auth';
import { Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';

import { WorkspaceSettingsView } from '../dtos/workspace-settings-view.object.js';
import type { WorkspaceSettings } from '../entities/workspace-settings.entity.js';

@Resolver(() => WorkspaceSettingsView)
export class WorkspaceSettingsViewResolver {
  constructor(private readonly issueStatusService: IssueStatusService) {}

  @PreAuthorize('read', IssueStatus)
  @ResolveField(() => IssueStatus, {
    description:
      'Default status for member-created issues. Falls back to the first active Backlog status.',
  })
  async defaultIssueStatus(@Parent() settings: WorkspaceSettings) {
    return await this.issueStatusService.defaultForWorkspace(
      settings.workspace.id,
      settings.defaultIssueStatus?.id,
    );
  }
}
