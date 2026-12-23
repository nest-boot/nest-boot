import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { Issue } from '@/app/issue/entities/issue.entity.js';

import { IssueCommentConnection } from '../dtos/issue-comment.connection.js';
import { IssueCommentConnectionArgs } from '../dtos/issue-comment-connection.args.js';
import { IssueCommentService } from '../services/issue-comment.service.js';

@Resolver(() => Issue)
export class IssueCommentsResolver {
  constructor(private readonly issueCommentService: IssueCommentService) {}

  @ResolveField(() => IssueCommentConnection, {
    description:
      'Root comments posted on this issue, ordered chronologically by `createdAt` ascending by default.',
  })
  async comments(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() issue: Issue,
    @Args() args: IssueCommentConnectionArgs,
  ) {
    return await this.issueCommentService.list(workspace, issue, args);
  }
}
