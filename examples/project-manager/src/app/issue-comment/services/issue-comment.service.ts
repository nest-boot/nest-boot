import { EntityManager } from '@mikro-orm/core';
import {
  authorize,
  can,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { OrderDirection } from '@nest-boot/graphql-connection';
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

import { IssueCommentConnection } from '../dtos/issue-comment.connection.js';
import type { IssueCommentConnectionArgs } from '../dtos/issue-comment-connection.args.js';
import type { IssueCommentCreateInput } from '../dtos/issue-comment-create.input.js';
import type { IssueCommentUpdateInput } from '../dtos/issue-comment-update.input.js';
import { IssueComment } from '../entities/issue-comment.entity.js';
import { IssueCommentRepository } from '../repositories/issue-comment.repository.js';

@Injectable()
export class IssueCommentService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueCommentRepository: IssueCommentRepository,
    private readonly fileMarkdownService: FileMarkdownService,
    private readonly issueService: IssueService,
  ) {}

  @PreAuthorize('read', IssueComment)
  async list(
    workspace: Workspace | null,
    issue: Issue,
    args: IssueCommentConnectionArgs,
    parent: IssueComment | string | null = null,
  ) {
    const { id } = requireWorkspace(workspace);
    assertValidFilterUuids(args.filter, ['createdBy.id'], args.query, [
      'created_by_id',
    ]);
    const pageArgs = {
      ...args,
      orderBy: args.orderBy ?? {
        field: 'createdAt' as const,
        direction: OrderDirection.ASC,
      },
    };
    if (parent instanceof IssueComment) {
      return await IssueCommentConnection.findByParent(
        parent,
        'children',
        pageArgs,
        {
          where: { workspace: id, issue: issue.id },
        },
      );
    }
    return await IssueCommentConnection.findByParent(
      issue,
      'comments',
      pageArgs,
      {
        where: { workspace: id, parent },
      },
    );
  }

  @PreAuthorize('read', IssueComment)
  async get(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.issueCommentRepository.findOne({
      id,
      workspace: current.id,
    });
  }

  @PreAuthorize('create', IssueComment)
  async create(workspace: Workspace | null, input: IssueCommentCreateInput) {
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
        const target = input.parentId
          ? await this.issueCommentRepository.findOneOrFail(
              { id: input.parentId, workspace: current.id, issue: issue.id },
              {
                populate: ['parent'],
                failHandler: () =>
                  new NotFoundException('Issue comment not found'),
              },
            )
          : null;
        // A third-level target already has both a parent and a grandparent.
        const parent = target?.parent?.$.parent ? target.parent.$ : target;
        // The loaded parent predates this reply. Keep the mutation result current.
        if (parent) {
          parent.hasChildren = true;
        }
        const content = await this.fileMarkdownService.persist(input.body);
        const comment = this.issueCommentRepository.create({
          issue,
          workspace: current.id,
          parent,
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

  @PreAuthorize('update', IssueComment)
  async update(
    workspace: Workspace | null,
    id: string,
    input: IssueCommentUpdateInput,
  ): Promise<IssueComment> {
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
        const { body } = input;
        const content =
          body === undefined
            ? undefined
            : await this.fileMarkdownService.persist(body);
        this.issueCommentRepository.assign(
          comment,
          {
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

  @PreAuthorize('delete', IssueComment)
  async delete(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async (em) => {
      const comment = await this.findForWrite(current.id, id);
      const memberId = RequestContext.isActive()
        ? RequestContext.get(WorkspaceMember)?.id
        : undefined;
      if (!memberId || comment.createdBy?.id !== memberId) {
        authorize('manage', IssueComment);
      }
      // Promote direct children without deleting replies by other authors.
      const replies = await this.issueCommentRepository.find({
        workspace: current.id,
        issue: comment.issue.id,
        parent: id,
      });
      for (const reply of replies) {
        reply.parent = comment.parent;
      }
      em.remove(comment);
      return comment.id;
    });
  }

  private async findForWrite(workspaceId: string, id: string) {
    const where = { id, workspace: workspaceId };
    const candidate = await this.issueCommentRepository.findOne(where, {
      fields: ['issue'],
    });
    if (!candidate) {
      throw new NotFoundException('Issue comment not found');
    }
    await this.issueService.requireWritableIssue(
      workspaceId,
      candidate.issue.id,
    );
    const comment = await this.issueCommentRepository.findOne(where, {
      refresh: true,
    });
    if (!comment) {
      throw new NotFoundException('Issue comment not found');
    }
    return comment;
  }
}
