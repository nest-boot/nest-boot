import { EntityManager } from '@mikro-orm/core';
import {
  authorize,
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
import type { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { ProjectCommentConnection } from '../dtos/project-comment.connection.js';
import type { ProjectCommentConnectionArgs } from '../dtos/project-comment-connection.args.js';
import type { ProjectCommentCreateInput } from '../dtos/project-comment-create.input.js';
import type { ProjectCommentUpdateInput } from '../dtos/project-comment-update.input.js';
import { ProjectComment } from '../entities/project-comment.entity.js';
import { ProjectCommentRepository } from '../repositories/project-comment.repository.js';

@Injectable()
export class ProjectCommentService {
  constructor(
    private readonly em: EntityManager,
    private readonly projectCommentRepository: ProjectCommentRepository,
    private readonly fileMarkdownService: FileMarkdownService,
    private readonly projectService: ProjectService,
  ) {}

  @PreAuthorize('read', ProjectComment)
  async list(
    workspace: Workspace | null,
    project: Project,
    args: ProjectCommentConnectionArgs,
    parent: ProjectComment | string | null = null,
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
    if (parent instanceof ProjectComment) {
      return await ProjectCommentConnection.findByParent(
        parent,
        'children',
        pageArgs,
        {
          where: { workspace: id, project: project.id },
        },
      );
    }
    return await ProjectCommentConnection.findByParent(
      project,
      'comments',
      pageArgs,
      {
        where: { workspace: id, parent },
      },
    );
  }

  @PreAuthorize('read', ProjectComment)
  async get(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.projectCommentRepository.findOne({
      id,
      workspace: current.id,
    });
  }

  @PreAuthorize('create', ProjectComment)
  async create(workspace: Workspace | null, input: ProjectCommentCreateInput) {
    const current = requireWorkspace(workspace);
    const actor = getAuditActor();
    if (!actor) {
      throw new ForbiddenException(
        'Commenting requires a workspace membership',
      );
    }

    return await this.em.transactional(
      async (em) => {
        const project = await this.projectService.lockActiveProject(
          current.id,
          input.projectId,
        );
        const target = input.parentId
          ? await this.projectCommentRepository.findOneOrFail(
              {
                id: input.parentId,
                workspace: current.id,
                project: project.id,
              },
              {
                populate: ['parent'],
                failHandler: () =>
                  new NotFoundException('Project comment not found'),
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
        const comment = this.projectCommentRepository.create({
          project,
          workspace: current.id,
          parent,
          body: content.markdown,
          createdBy: actor,
          lastModifiedAt: new Date(),
          lastModifiedBy: actor,
        });
        em.persist(comment);
        if (content.fileIds.length) {
          await this.fileMarkdownService.sync(comment, content.fileIds);
        }
        return comment;
      },
      { clear: true },
    );
  }

  @PreAuthorize('update', ProjectComment)
  async update(
    workspace: Workspace | null,
    id: string,
    input: ProjectCommentUpdateInput,
  ): Promise<ProjectComment> {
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
        this.projectCommentRepository.assign(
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

  @PreAuthorize('delete', ProjectComment)
  async delete(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async (em) => {
      const comment = await this.findForWrite(current.id, id);
      const memberId = RequestContext.isActive()
        ? RequestContext.get(WorkspaceMember)?.id
        : undefined;
      if (!memberId || comment.createdBy?.id !== memberId) {
        authorize('manage', ProjectComment);
      }
      // Promote direct children without deleting replies by other authors.
      const replies = await this.projectCommentRepository.find({
        workspace: current.id,
        project: comment.project.id,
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
    const candidate = await this.projectCommentRepository.findOne(where, {
      fields: ['project'],
    });
    if (!candidate) {
      throw new NotFoundException('Project comment not found');
    }
    await this.projectService.lockActiveProject(
      workspaceId,
      candidate.project.id,
    );
    const comment = await this.projectCommentRepository.findOne(where, {
      refresh: true,
    });
    if (!comment) {
      throw new NotFoundException('Project comment not found');
    }
    return comment;
  }
}
