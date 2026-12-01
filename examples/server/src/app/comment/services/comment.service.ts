import { EntityManager } from '@mikro-orm/core';
import { AuthContext, authorize, type Workspace } from '@nest-boot/auth';
import {
  ConnectionManager,
  OrderDirection,
} from '@nest-boot/graphql-connection';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { FileService } from '@/app/file/services/file.service.js';
import { FileMarkdownService } from '@/app/file/services/file-markdown.service.js';
import type { Issue } from '@/app/issue/entities/issue.entity.js';
import { requireWritableIssue } from '@/app/issue/utils/require-writable-issue.util.js';

import { CommentConnection } from '../dtos/comment.connection.js';
import type { CommentConnectionArgs } from '../dtos/comment-connection.args.js';
import type { CreateCommentInput } from '../dtos/create-comment.input.js';
import type { UpdateCommentInput } from '../dtos/update-comment.input.js';
import { Comment } from '../entities/comment.entity.js';

@Injectable()
export class CommentService {
  constructor(
    private readonly em: EntityManager,
    private readonly authContext: AuthContext,
    private readonly cm: ConnectionManager,
    private readonly fileMarkdownService: FileMarkdownService,
    private readonly fileService: FileService,
  ) {}

  async list(
    workspace: Workspace | null,
    issue: Issue,
    args: CommentConnectionArgs,
  ) {
    const { id } = requireWorkspace(workspace);
    authorize('read', Comment);
    return await this.cm.find(
      CommentConnection,
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'createdAt',
          direction: OrderDirection.ASC,
        },
      },
      { where: { workspace: id, issue: { id: issue.id, workspace: id } } },
    );
  }

  async get(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    authorize('read', Comment);
    return await this.em.findOne(Comment, { id, workspace: current.id });
  }

  async create(workspace: Workspace | null, input: CreateCommentInput) {
    const current = requireWorkspace(workspace);
    authorize('create', Comment);
    const actor = getAuditActor(this.authContext);
    if (!actor) {
      throw new ForbiddenException(
        'Commenting requires a workspace membership',
      );
    }

    return await this.fileService.withUploads(async (em, uploadedKeys) => {
      const issue = await requireWritableIssue(em, current.id, input.issueId);
      const content = await this.fileMarkdownService.persist(
        em,
        current.id,
        input.body,
        uploadedKeys,
      );
      const comment = em.create(Comment, {
        issue,
        workspace: current.id,
        body: content.markdown,
        createdBy: actor,
        lastModifiedAt: new Date(),
        lastModifiedBy: actor,
      });
      em.persist(comment);
      if (content.fileIds.length) {
        await this.fileService.replaceReferences(em, comment, content.fileIds);
      }
      return comment;
    });
  }

  async update(
    workspace: Workspace | null,
    id: string,
    input: UpdateCommentInput,
  ): Promise<Comment> {
    const current = requireWorkspace(workspace);
    authorize('update', Comment);
    return await this.fileService.withUploads(async (em, uploadedKeys) => {
      const comment = await this.findForWrite(em, current.id, id);
      const memberId = this.authContext.member?.id;
      if (!memberId || comment.createdBy?.id !== memberId) {
        throw new ForbiddenException('Only the comment author can edit it');
      }
      const { body, ...fields } = input;
      const content =
        body === undefined
          ? undefined
          : await this.fileMarkdownService.persist(
              em,
              current.id,
              body,
              uploadedKeys,
            );
      em.assign(
        comment,
        {
          ...fields,
          body: content?.markdown,
          lastModifiedAt: new Date(),
          lastModifiedBy: getAuditActor(this.authContext),
        },
        { ignoreUndefined: true },
      );
      if (content) {
        await this.fileService.replaceReferences(em, comment, content.fileIds);
      }
      return comment;
    });
  }

  async delete(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    authorize('delete', Comment);
    return await this.em.transactional(async (em) => {
      const comment = await this.findForWrite(em, current.id, id);
      const memberId = this.authContext.member?.id;
      if (!memberId || comment.createdBy?.id !== memberId) {
        authorize('update', current);
      }
      em.remove(comment);
      return comment.id;
    });
  }

  private async findForWrite(
    em: EntityManager,
    workspaceId: string,
    id: string,
  ) {
    const where = { id, workspace: workspaceId };
    const candidate = await em.findOne(Comment, where, { fields: ['issue'] });
    if (!candidate) {
      throw new NotFoundException('Comment not found');
    }
    await requireWritableIssue(em, workspaceId, candidate.issue.id);
    const comment = await em.findOne(Comment, where, { refresh: true });
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }
    return comment;
  }
}
