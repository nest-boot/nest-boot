import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, ID, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { Issue } from '@/app/issue/entities/issue.entity.js';

import { IssueLabelConnection } from '../dtos/issue-label.connection.js';
import { IssueLabelConnectionArgs } from '../dtos/issue-label-connection.args.js';
import { IssueLabelService } from '../services/issue-label.service.js';

@Resolver(() => Issue)
export class IssueLabelsResolver {
  constructor(private readonly issueLabelService: IssueLabelService) {}

  @ResolveField(() => [ID], {
    description:
      'IDs of the labels applied to this issue, including retired labels.',
  })
  async labelIds(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() issue: Issue,
  ) {
    return await this.issueLabelService.assignedIds(workspace, issue);
  }
  @ResolveField(() => IssueLabelConnection, {
    description:
      'Labels assigned to this issue, ordered by `name` ascending by default.',
  })
  async labels(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() issue: Issue,
    @Args() args: IssueLabelConnectionArgs,
  ) {
    return await this.issueLabelService.list(workspace, args, issue);
  }
}
