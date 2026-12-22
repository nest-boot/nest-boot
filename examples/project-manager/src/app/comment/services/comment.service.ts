import { EntityManager } from '@mikro-orm/core';
import {
  authorize,
  can,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import {
  ConnectionManager,
  OrderDirection,
} from '@nest-boot/graphql-connection';
import { RequestContext } from '@nest-boot/request-context';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { assertValidFilterUuids } from '@/app/common/utils/assert-valid-filter-uuids.util.js';
import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { FileMarkdownService } from '@/app/file-markdown/services/file-markdown.service.js';
import type { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';

import { CommentConnection } from '../dtos/comment.connection.js';
import type { CommentConnectionArgs } from '../dtos/comment-connection.args.js';
import type { CreateCommentInput } from '../dtos/create-comment.input.js';
import type { UpdateCommentInput } from '../dtos/update-comment.input.js';
import { Comment } from '../entities/comment.entity.js';
import { CommentRepository } from '../repositories/comment.repository.js';

@Injectable()
export class CommentService {
  constructor(
    private readonly em: EntityManager,
    private readonly commentRepository: CommentRepository,
    private readonly cm: ConnectionManager,
    private readonly fileMarkdownService: FileMarkdownService,
    private readonly issueService: IssueService,
  ) {}

  @PreAuthorize('read', Comment)
  async list(
    workspace: Workspace | null,
    issue: Issue,
    args: CommentConnectionArgs,
  ) {
    const { id } = requireWorkspace(workspace);
    assertValidFilterUuids(args.filter, ['createdBy.id'], args.query, [
      'created_by_id',
    ]);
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

  @PreAuthorize('read', Comment)
  async get(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.commentRepository.findOne({ id, workspace: current.id });
  }

  @PreAuthorize('create', Comment)
  async create(workspace: Workspace | null, input: CreateCommentInput) {
    const current = requireWorkspace(workspace);
    const actor = getAuditActor();
    if (!actor) {
      throw new ForbiddenException(
        'Commenting requires a workspace membership',
      );
    }

    return await this.em.transactional(
      async (em) => {
        const issue = await this.issueService.requireWritableIssue(
          current.id,
          input.issueId,
        );
        const content = await this.fileMarkdownService.persist(input.body);
        const comment = this.commentRepository.create({
          issue,
          workspace: current.id,
          body: content.markdown,
          createdBy: actor,
          lastModifiedAt: new Date(),
          lastModifiedBy: actor,
        });
        if (issue.triageSnoozedUntil && can('update', issue)) {
          issue.triageSnoozedUntil = null;
          issue.lastModifiedAt = comment.lastModifiedAt;
          issue.lastModifiedBy = actor;
        }
        em.persist(comment);
        if (content.fileIds.length) {
          await this.fileMarkdownService.sync(comment, content.fileIds);
        }
        return comment;
      },
      { clear: true },
    );
  }

  @PreAuthorize('update', Comment)
  async update(
    workspace: Workspace | null,
    id: string,
    input: UpdateCommentInput,
  ): Promise<Comment> {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(
      async () => {
        const comment = await this.findForWrite(current.id, id);
        const memberId = RequestContext.isActive()
          ? RequestContext.get(WorkspaceMember)?.id
          : undefined;
        if (!memberId || comment.createdBy?.id !== memberId) {
          throw new ForbiddenException('Only the comment author can edit it');
        }
        const { body, ...fields } = input;
        const content =
          body === undefined
            ? undefined
            : await this.fileMarkdownService.persist(body);
        this.commentRepository.assign(
          comment,
          {
            ...fields,
            body: content?.markdown,
            lastModifiedAt: new Date(),
            lastModifiedBy: getAuditActor(),
          },
          { ignoreUndefined: true },
        );
        if (content) {
          await this.fileMarkdownService.sync(comment, content.fileIds);
        }
        return comment;
      },
      { clear: true },
    );
  }

  @PreAuthorize('delete', Comment)
  async delete(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async (em) => {
      const comment = await this.findForWrite(current.id, id);
      const memberId = RequestContext.isActive()
        ? RequestContext.get(WorkspaceMember)?.id
        : undefined;
      if (!memberId || comment.createdBy?.id !== memberId) {
        authorize('update', current);
      }
      em.remove(comment);
      return comment.id;
    });
  }

  private async findForWrite(workspaceId: string, id: string) {
    const where = { id, workspace: workspaceId };
    const candidate = await this.commentRepository.findOne(where, {
      fields: ['issue'],
    });
    if (!candidate) {
      throw new NotFoundException('Comment not found');
    }
    await this.issueService.requireWritableIssue(
      workspaceId,
      candidate.issue.id,
    );
    const comment = await this.commentRepository.findOne(where, {
      refresh: true,
    });
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }
    return comment;
  }
}
