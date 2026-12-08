import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { Issue } from '@/app/issue/entities/issue.entity.js';

import { CommentConnection } from '../dtos/comment.connection.js';
import { CommentConnectionArgs } from '../dtos/comment-connection.args.js';
import { CommentService } from '../services/comment.service.js';

@Resolver(() => Issue)
export class IssueCommentsResolver {
  constructor(private readonly commentService: CommentService) {}

  @ResolveField(() => CommentConnection, {
    description:
      'Comments posted on this issue, ordered chronologically by `createdAt` ascending by default.',
  })
  async comments(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() issue: Issue,
    @Args() args: CommentConnectionArgs,
  ) {
    return await this.commentService.list(workspace, issue, args);
  }
}
