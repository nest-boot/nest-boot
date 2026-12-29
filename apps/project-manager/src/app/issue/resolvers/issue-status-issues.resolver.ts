import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';
import { Count } from '@nest-boot/graphql-connection';

import { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';

import { IssueConnection } from '../dtos/issue.connection.js';
import { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import { IssueService } from '../services/issue.service.js';

@Resolver(() => IssueStatus)
export class IssueStatusIssuesResolver {
  constructor(private readonly issueService: IssueService) {}

  @ResolveField(() => IssueConnection, {
    description:
      'Issues currently in this issue status, with cursor pagination and optional filters. Archived and trashed issues are excluded unless requested.',
  })
  async issues(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() status: IssueStatus,
    @Args() args: IssueConnectionArgs,
  ) {
    return await this.issueService.listStatusIssues(workspace, status, args);
  }

  @ResolveField(() => Count, {
    description:
      'Counts issues in this status in the current workspace, excluding archived and trashed issues.',
  })
  async issuesCount(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() status: IssueStatus,
  ) {
    return await this.issueService.countStatusIssues(workspace, status);
  }
}
