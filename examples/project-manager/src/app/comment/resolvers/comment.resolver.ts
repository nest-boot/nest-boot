import {
  AuthWorkspace,
  can,
  PreAuthorize,
  type Workspace,
} from '@nest-boot/auth';
import {
  WorkspaceFile,
  WorkspaceFileConnection,
  WorkspaceFileConnectionArgs,
} from '@nest-boot/file';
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

import { CommentCreateInput } from '../dtos/comment-create.input.js';
import { CommentUpdateInput } from '../dtos/comment-update.input.js';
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

  @ResolveField(() => String, {
    description:
      'The comment’s message body in Markdown, with embedded workspace file URLs signed on read.',
  })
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

  @ResolveField(() => WorkspaceFileConnection, {
    description: 'Workspace files referenced by images in the comment body.',
  })
  bodyFiles(
    @Parent() comment: Comment,
    @Args() args: WorkspaceFileConnectionArgs,
  ) {
    return this.fileMarkdownService.listFiles(comment, args);
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => Issue, {
    description: 'The issue that this comment belongs to.',
  })
  async issue(@Parent() comment: Comment) {
    return await comment.issue.loadOrFail({
      dataloader: true,
      populate: ['status', 'project'],
    });
  }

  @PreAuthorize('read', Comment)
  @Query(() => Comment, {
    nullable: true,
    description:
      'Finds a comment in the current workspace by UUID, or returns null if it does not exist.',
  })
  async comment(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the comment to fetch.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.commentService.get(workspace, id);
  }

  @PreAuthorize('create', Comment)
  @Mutation(() => Comment, {
    description: 'Creates a new Markdown comment on an active issue.',
  })
  async commentCreate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', {
      description: 'The target issue UUID and comment Markdown body.',
    })
    input: CommentCreateInput,
  ) {
    return await this.commentService.create(workspace, input);
  }

  @PreAuthorize('update', Comment)
  @Mutation(() => Comment, {
    description:
      'Updates the Markdown body of an existing comment on an active issue. Restricted to the comment’s original author.',
  })
  async commentUpdate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the comment to update.' },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'The replacement comment content.',
    })
    input: CommentUpdateInput,
  ) {
    return await this.commentService.update(workspace, id, input);
  }

  @PreAuthorize('delete', Comment)
  @Mutation(() => ID, {
    description:
      'Permanently deletes a comment on an active issue and returns its UUID. Authors need `comment:write`. Deleting another member’s comment requires workspace update permission.',
  })
  async commentDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the comment to delete.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.commentService.delete(workspace, id);
  }
}
