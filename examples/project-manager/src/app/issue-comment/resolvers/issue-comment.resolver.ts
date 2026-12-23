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

import { IssueCommentConnection } from '../dtos/issue-comment.connection.js';
import { IssueCommentConnectionArgs } from '../dtos/issue-comment-connection.args.js';
import { IssueCommentCreateInput } from '../dtos/issue-comment-create.input.js';
import { IssueCommentUpdateInput } from '../dtos/issue-comment-update.input.js';
import { IssueComment } from '../entities/issue-comment.entity.js';
import { IssueCommentService } from '../services/issue-comment.service.js';

@Resolver(() => IssueComment)
export class IssueCommentResolver extends mixinAuditResolver() {
  constructor(
    private readonly issueCommentService: IssueCommentService,
    private readonly fileMarkdownService: FileMarkdownService,
  ) {
    super();
  }

  @ResolveField(() => String, {
    description:
      'The comment’s message body in Markdown, with embedded workspace file URLs signed on read.',
  })
  async body(
    @Parent() comment: IssueComment,
    @AuthWorkspace() workspace: Workspace | null,
  ): Promise<string> {
    return workspace?.id === comment.workspace.id &&
      can('read', IssueComment) &&
      can('read', WorkspaceFile)
      ? await this.fileMarkdownService.sign(comment.body)
      : comment.body;
  }

  @ResolveField(() => WorkspaceFileConnection, {
    description: 'Workspace files referenced by images in the comment body.',
  })
  bodyFiles(
    @Parent() comment: IssueComment,
    @Args() args: WorkspaceFileConnectionArgs,
  ) {
    return this.fileMarkdownService.listFiles(comment, args);
  }

  @PreAuthorize('read', IssueComment)
  @ResolveField(() => IssueComment, {
    nullable: true,
    description: 'The parent in the three-level discussion tree.',
  })
  async parent(@Parent() comment: IssueComment) {
    return (await comment.parent?.load({ dataloader: true })) ?? null;
  }

  @ResolveField(() => IssueCommentConnection, {
    description: 'Direct replies in this thread, oldest first by default.',
  })
  async children(
    @Parent() comment: IssueComment,
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: IssueCommentConnectionArgs,
  ) {
    return await this.issueCommentService.list(
      workspace,
      comment.issue.unwrap(),
      args,
      comment,
    );
  }

  @PreAuthorize('read', Issue)
  @ResolveField(() => Issue, {
    description: 'The issue that this comment belongs to.',
  })
  async issue(@Parent() comment: IssueComment) {
    return await comment.issue.loadOrFail({
      dataloader: true,
      populate: ['status', 'project'],
    });
  }

  @PreAuthorize('read', IssueComment)
  @Query(() => IssueComment, {
    nullable: true,
    description:
      'Finds a comment in the current workspace by UUID, or returns null if it does not exist.',
  })
  async issueComment(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the comment to fetch.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueCommentService.get(workspace, id);
  }

  @PreAuthorize('create', IssueComment)
  @Mutation(() => IssueComment, {
    description: 'Creates a new Markdown comment on an active issue.',
  })
  async issueCommentCreate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', {
      description: 'The target issue UUID and comment Markdown body.',
    })
    input: IssueCommentCreateInput,
  ) {
    return await this.issueCommentService.create(workspace, input);
  }

  @PreAuthorize('update', IssueComment)
  @Mutation(() => IssueComment, {
    description:
      'Updates the Markdown body of an existing comment on an active issue. Restricted to the comment’s original author.',
  })
  async issueCommentUpdate(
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
    input: IssueCommentUpdateInput,
  ) {
    return await this.issueCommentService.update(workspace, id, input);
  }

  @PreAuthorize('delete', IssueComment)
  @Mutation(() => ID, {
    description:
      'Permanently deletes a comment on an active issue and returns its UUID. Authors need `issue-comment:write`. Deleting another member’s comment requires `issue-comment:manage`.',
  })
  async issueCommentDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the comment to delete.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.issueCommentService.delete(workspace, id);
  }
}
