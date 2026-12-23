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
import { Project } from '@/app/project/entities/project.entity.js';

import { ProjectCommentConnection } from '../dtos/project-comment.connection.js';
import { ProjectCommentConnectionArgs } from '../dtos/project-comment-connection.args.js';
import { ProjectCommentCreateInput } from '../dtos/project-comment-create.input.js';
import { ProjectCommentUpdateInput } from '../dtos/project-comment-update.input.js';
import { ProjectComment } from '../entities/project-comment.entity.js';
import { ProjectCommentService } from '../services/project-comment.service.js';

@Resolver(() => ProjectComment)
export class ProjectCommentResolver extends mixinAuditResolver() {
  constructor(
    private readonly projectCommentService: ProjectCommentService,
    private readonly fileMarkdownService: FileMarkdownService,
  ) {
    super();
  }

  @ResolveField(() => String, {
    description:
      'The comment’s message body in Markdown, with embedded workspace file URLs signed on read.',
  })
  async body(
    @Parent() comment: ProjectComment,
    @AuthWorkspace() workspace: Workspace | null,
  ): Promise<string> {
    return workspace?.id === comment.workspace.id &&
      can('read', ProjectComment) &&
      can('read', WorkspaceFile)
      ? await this.fileMarkdownService.sign(comment.body)
      : comment.body;
  }

  @ResolveField(() => WorkspaceFileConnection, {
    description: 'Workspace files referenced by images in the comment body.',
  })
  bodyFiles(
    @Parent() comment: ProjectComment,
    @Args() args: WorkspaceFileConnectionArgs,
  ) {
    return this.fileMarkdownService.listFiles(comment, args);
  }

  @PreAuthorize('read', ProjectComment)
  @ResolveField(() => ProjectComment, {
    nullable: true,
    description: 'The parent in the three-level discussion tree.',
  })
  async parent(@Parent() comment: ProjectComment) {
    return (await comment.parent?.load({ dataloader: true })) ?? null;
  }

  @ResolveField(() => ProjectCommentConnection, {
    description: 'Direct replies in this thread, oldest first by default.',
  })
  async children(
    @Parent() comment: ProjectComment,
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: ProjectCommentConnectionArgs,
  ) {
    return await this.projectCommentService.list(
      workspace,
      comment.project.unwrap(),
      args,
      comment,
    );
  }

  @PreAuthorize('read', Project)
  @ResolveField(() => Project, {
    description: 'The project that this comment belongs to.',
  })
  async project(@Parent() comment: ProjectComment) {
    return await comment.project.loadOrFail({
      dataloader: true,
      populate: ['status'],
    });
  }

  @PreAuthorize('read', ProjectComment)
  @Query(() => ProjectComment, {
    nullable: true,
    description:
      'Finds a comment in the current workspace by UUID, or returns null if it does not exist.',
  })
  async projectComment(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the comment to fetch.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.projectCommentService.get(workspace, id);
  }

  @PreAuthorize('create', ProjectComment)
  @Mutation(() => ProjectComment, {
    description: 'Creates a new Markdown comment on an active project.',
  })
  async projectCommentCreate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', {
      description: 'The target project UUID and comment Markdown body.',
    })
    input: ProjectCommentCreateInput,
  ) {
    return await this.projectCommentService.create(workspace, input);
  }

  @PreAuthorize('update', ProjectComment)
  @Mutation(() => ProjectComment, {
    description:
      'Updates the Markdown body of an existing comment on an active project. Restricted to the comment’s original author.',
  })
  async projectCommentUpdate(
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
    input: ProjectCommentUpdateInput,
  ) {
    return await this.projectCommentService.update(workspace, id, input);
  }

  @PreAuthorize('delete', ProjectComment)
  @Mutation(() => ID, {
    description:
      'Permanently deletes a comment on an active project and returns its UUID. Authors need `project-comment:write`. Deleting another member’s comment requires `project-comment:manage`.',
  })
  async projectCommentDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the comment to delete.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.projectCommentService.delete(workspace, id);
  }
}
