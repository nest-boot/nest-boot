import { AuthWorkspace, Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { IssueStatusConnection } from '../dtos/issue-status.connection.js';
import { IssueStatusConnectionArgs } from '../dtos/issue-status-connection.args.js';
import { IssueStatusService } from '../services/issue-status.service.js';

@Resolver(() => Workspace)
export class WorkspaceIssueStatusesResolver {
  constructor(private readonly issueStatusService: IssueStatusService) {}

  @ResolveField(() => IssueStatusConnection, {
    description:
      'Issue statuses configured in this workspace, ordered by category progression and `position` ascending by default.',
  })
  async issueStatuses(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() parent: Workspace,
    @Args() args: IssueStatusConnectionArgs,
  ) {
    return await this.issueStatusService.list(workspace, args, parent.id);
  }
}
