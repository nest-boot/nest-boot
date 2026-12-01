import { EntityManager, type FilterQuery, LockMode } from '@mikro-orm/core';
import type { SqlEntityManager } from '@mikro-orm/sql';
import { AuthContext, authorize, can, type Workspace } from '@nest-boot/auth';
import { CustomFieldService } from '@nest-boot/custom-field';
import {
  ConnectionManager,
  OrderDirection,
} from '@nest-boot/graphql-connection';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { retryOnDeadlock } from '@/app/common/utils/retry-on-deadlock.util.js';
import { trashCutoff } from '@/app/common/utils/trash-cutoff.util.js';
import { trashVisibility } from '@/app/common/utils/trash-visibility.util.js';

import type { CreateProjectInput } from '../dtos/create-project.input.js';
import { ProjectConnection } from '../dtos/project.connection.js';
import type { ProjectConnectionArgs } from '../dtos/project-connection.args.js';
import type { ProjectCountArgs } from '../dtos/project-count.args.js';
import type { UpdateProjectInput } from '../dtos/update-project.input.js';
import { Project } from '../entities/project.entity.js';

@Injectable()
export class ProjectService {
  constructor(
    private readonly em: EntityManager,
    private readonly customFieldService: CustomFieldService,
    private readonly authContext: AuthContext,
    private readonly cm: ConnectionManager,
  ) {}

  async list(workspace: Workspace | null, args: ProjectConnectionArgs) {
    const { includeDeleted, includeArchived, ...connectionArgs } = args;
    const where = this.projectsWhere(workspace, {
      includeDeleted,
      includeArchived,
    });

    return await this.cm.find(
      ProjectConnection,
      {
        ...connectionArgs,
        orderBy: args.orderBy ?? {
          field: 'name',
          direction: OrderDirection.ASC,
        },
      },
      { where },
    );
  }

  async count(workspace: Workspace | null, args: ProjectCountArgs) {
    return await this.cm.count(ProjectConnection, args, {
      where: this.projectsWhere(workspace, args),
    });
  }

  private projectsWhere(
    workspace: Workspace | null,
    {
      includeDeleted,
      includeArchived,
    }: Pick<ProjectCountArgs, 'includeDeleted' | 'includeArchived'>,
  ): FilterQuery<Project> {
    const { id: workspaceId } = requireWorkspace(workspace);
    authorize('read', Project);
    return {
      workspace: workspaceId,
      ...trashVisibility(includeDeleted, includeArchived),
    };
  }

  async get(workspace: Workspace | null, id: string) {
    const { id: workspaceId } = requireWorkspace(workspace);
    authorize('read', Project);
    return await this.em.findOne(Project, {
      id,
      workspace: workspaceId,
      $or: [{ deletedAt: null }, { deletedAt: { $gt: trashCutoff() } }],
    });
  }

  async create(workspace: Workspace | null, input: CreateProjectInput) {
    const { id: workspaceId } = requireWorkspace(workspace);
    authorize('create', Project);
    return await this.em.transactional(async (em) => {
      const actor = getAuditActor(this.authContext);
      const { customFields, ...fields } = input;
      const project = em.create(Project, {
        ...fields,
        workspace: workspaceId,
        createdBy: actor,
        updatedBy: actor,
      });
      await this.customFieldService.applyValueChanges(
        em,
        project,
        'create',
        customFields ?? [],
      );
      await em.persist(project).flush();
      return project;
    });
  }

  async update(
    workspace: Workspace | null,
    id: string,
    input: UpdateProjectInput,
  ): Promise<Project> {
    const { id: workspaceId } = requireWorkspace(workspace);
    authorize('update', Project);
    return await retryOnDeadlock(() =>
      this.em.transactional(
        async (em) => {
          const project = await this.findForWrite(em, workspaceId, id);
          authorize('update', project);
          if (project.archivedAt || project.deletedAt) {
            throw new ConflictException(
              'Restore this project before editing it',
            );
          }
          const { customFields, ...fields } = input;
          if (customFields?.length) {
            await this.customFieldService.applyValueChanges(
              em,
              project,
              'update',
              customFields,
            );
          }
          return em.assign(
            project,
            {
              ...fields,
              updatedBy: getAuditActor(this.authContext),
            },
            { ignoreUndefined: true },
          );
        },
        { clear: true },
      ),
    );
  }

  async archiveProject(workspace: Workspace | null, id: string) {
    const { id: workspaceId } = requireWorkspace(workspace);
    authorize('update', Project);
    return await this.em.transactional(async (em) => {
      const project = await this.findForWrite(em, workspaceId, id);
      if (project.deletedAt) {
        throw new ConflictException('Restore this project before archiving it');
      }
      if (!project.archivedAt) {
        const actor = getAuditActor(this.authContext);
        project.archivedAt = new Date();
        project.archivedBy = actor;
        project.updatedBy = actor;
      }
      return project;
    });
  }

  async deleteProject(workspace: Workspace | null, id: string) {
    const { id: workspaceId } = requireWorkspace(workspace);
    authorize('delete', Project);
    return await this.em.transactional(async (em) => {
      const project = await this.findForWrite(em, workspaceId, id);
      if (!project.deletedAt) {
        const actor = getAuditActor(this.authContext);
        project.deletedAt = new Date();
        project.deletedBy = actor;
        project.updatedBy = actor;
      }
      return project.id;
    });
  }

  async unarchiveProject(workspace: Workspace | null, id: string) {
    const { id: workspaceId } = requireWorkspace(workspace);
    if (!can('update', Project) && !can('delete', Project)) {
      authorize('update', Project);
    }
    return await this.em.transactional(async (em) => {
      const project = await this.findForWrite(em, workspaceId, id);
      authorize(project.deletedAt ? 'delete' : 'update', Project);
      if (project.deletedAt && project.deletedAt <= trashCutoff()) {
        throw new ConflictException('The project recovery period has expired');
      }
      if (project.deletedAt || project.archivedAt) {
        project.deletedAt = null;
        project.deletedBy = null;
        project.archivedAt = null;
        project.archivedBy = null;
        project.updatedBy = getAuditActor(this.authContext);
      }
      return project;
    });
  }

  async purgeDeletedProjects(): Promise<void> {
    await this.em.transactional(async (em) => {
      const projects = await em.find(
        Project,
        { deletedAt: { $lte: trashCutoff() } },
        { fields: ['id'], lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (projects.length === 0) {
        return;
      }
      const ids = projects.map(({ id }) => id);
      // Clear only the project side of the workspace-scoped Issue–Project relation.
      await (em as SqlEntityManager).execute(
        'update issue set project_id = null where project_id = any(?::uuid[])',
        [`{${ids.join(',')}}`],
        'run',
      );
      await em.nativeDelete(Project, { id: { $in: ids } });
    });
  }

  private async findForWrite(
    em: EntityManager,
    workspaceId: string,
    id: string,
  ) {
    const project = await em.findOne(
      Project,
      { id, workspace: workspaceId },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    return project;
  }
}
