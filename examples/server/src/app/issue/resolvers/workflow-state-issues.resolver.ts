import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { WorkflowState } from '@/app/workflow-state/entities/workflow-state.entity.js';

import { IssueConnection } from '../dtos/issue.connection.js';
import { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import { IssueService } from '../services/issue.service.js';

@Resolver(() => WorkflowState)
export class WorkflowStateIssuesResolver {
  constructor(private readonly issueService: IssueService) {}

  @ResolveField(() => IssueConnection, {
    description:
      'Issues currently in this workflow state, with cursor pagination and optional filters. Archived and trashed issues are excluded unless requested.',
  })
  async issues(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() state: WorkflowState,
    @Args() args: IssueConnectionArgs,
  ) {
    return await this.issueService.listStateIssues(workspace, state, args);
  }
}
