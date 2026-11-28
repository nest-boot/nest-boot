import { authorize, AuthWorkspace, can, type Workspace } from '@nest-boot/auth';
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';

import { BigintIdPipe } from '@/app/common/pipes/bigint-id-pipe.js';
import { AuditedEntityResolver } from '@/app/common/resolvers/audited-entity.resolver.js';
import { File } from '@/app/file/entities/file.entity.js';
import { FileMarkdownService } from '@/app/file/services/file-markdown.service.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';

import { CreateCommentInput } from '../dtos/create-comment.input.js';
import { UpdateCommentInput } from '../dtos/update-comment.input.js';
import { Comment } from '../entities/comment.entity.js';
import { CommentService } from '../services/comment.service.js';

@Resolver(() => Comment)
export class CommentResolver extends AuditedEntityResolver {
  constructor(
    private readonly commentService: CommentService,
    private readonly fileMarkdownService: FileMarkdownService,
  ) {
    super();
  }

  @ResolveField(() => String)
  async body(
    @Parent() comment: Comment,
    @AuthWorkspace() workspace: Workspace | null,
  ): Promise<string> {
    return workspace?.id === comment.workspace.id &&
      can('read', Comment) &&
      can('read', File)
      ? await this.fileMarkdownService.sign(workspace.id, comment.body)
      : comment.body;
  }

  @ResolveField(() => Issue)
  async issue(@Parent() comment: Comment) {
    authorize('read', Issue);
    return await comment.issue.loadOrFail({
      dataloader: true,
      populate: ['state', 'project'],
    });
  }

  @Query(() => Comment, { nullable: true })
  async comment(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
  ) {
    return await this.commentService.get(workspace, id);
  }

  @Mutation(() => Comment)
  async createComment(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: CreateCommentInput,
  ) {
    return await this.commentService.create(workspace, input);
  }

  @Mutation(() => Comment)
  async updateComment(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
    @Args('input') input: UpdateCommentInput,
  ) {
    return await this.commentService.update(workspace, id, input);
  }

  @Mutation(() => ID)
  async deleteComment(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
  ) {
    return await this.commentService.delete(workspace, id);
  }
}
