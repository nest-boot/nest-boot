import {
  AuthWorkspace,
  can,
  PreAuthorize,
  type Workspace,
} from '@nest-boot/auth';
import { WorkspaceFile } from '@nest-boot/file';
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';
import { mixinAuditResolver } from '@/app/common/utils/mixin-audit-resolver.util.js';
import { FileMarkdownService } from '@/app/file-markdown/services/file-markdown.service.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';

import { CreateCommentInput } from '../dtos/create-comment.input.js';
import { UpdateCommentInput } from '../dtos/update-comment.input.js';
import { Comment } from '../entities/comment.entity.js';
import { CommentService } from '../services/comment.service.js';

@Resolver(() => Comment)
export class CommentResolver extends mixinAuditResolver() {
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
      can('read', WorkspaceFile)
      ? await this.fileMarkdownService.sign(comment.body)
      : comment.body;
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => Issue)
  async issue(@Parent() comment: Comment) {
    return await comment.issue.loadOrFail({
      dataloader: true,
      populate: ['state', 'project'],
    });
  }

  @PreAuthorize('read', Comment)
  @Query(() => Comment, { nullable: true })
  async comment(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.commentService.get(workspace, id);
  }

  @PreAuthorize('create', Comment)
  @Mutation(() => Comment)
  async createComment(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: CreateCommentInput,
  ) {
    return await this.commentService.create(workspace, input);
  }

  @PreAuthorize('update', Comment)
  @Mutation(() => Comment)
  async updateComment(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
    @Args('input') input: UpdateCommentInput,
  ) {
    return await this.commentService.update(workspace, id, input);
  }

  @PreAuthorize('delete', Comment)
  @Mutation(() => ID)
  async deleteComment(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.commentService.delete(workspace, id);
  }
}
