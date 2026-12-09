import { EntityManager, type FilterQuery, LockMode } from '@mikro-orm/core';
import type { SqlEntityManager } from '@mikro-orm/sql';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { CustomFieldService } from '@nest-boot/custom-field';
import {
  ConnectionManager,
  OrderDirection,
} from '@nest-boot/graphql-connection';
import {
  BadRequestException,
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
import { ProjectRepository } from '../repositories/project.repository.js';
import { assertValidProjectPriorityFilters } from '../utils/assert-valid-project-priority-filters.util.js';

@Injectable()
export class ProjectService {
  constructor(
    private readonly em: EntityManager,
    private readonly projectRepository: ProjectRepository,
    private readonly customFieldService: CustomFieldService,
    private readonly cm: ConnectionManager,
  ) {}

  @PreAuthorize('read', Project)
  async list(workspace: Workspace | null, args: ProjectConnectionArgs) {
    const { includeTrashed, includeArchived, ...connectionArgs } = args;
    const where = this.projectsWhere(workspace, {
      includeTrashed,
      includeArchived,
    });
    assertValidProjectPriorityFilters(args);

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

  @PreAuthorize('read', Project)
  async count(workspace: Workspace | null, args: ProjectCountArgs) {
    const where = this.projectsWhere(workspace, args);
    assertValidProjectPriorityFilters(args);
    return await this.cm.count(ProjectConnection, args, {
      where,
    });
  }

  private projectsWhere(
    workspace: Workspace | null,
    {
      includeTrashed,
      includeArchived,
    }: Pick<ProjectCountArgs, 'includeTrashed' | 'includeArchived'>,
  ): FilterQuery<Project> {
    const { id: workspaceId } = requireWorkspace(workspace);
    return {
      workspace: workspaceId,
      ...trashVisibility(includeTrashed, includeArchived),
    };
  }

  @PreAuthorize('read', Project)
  async get(workspace: Workspace | null, id: string) {
    const { id: workspaceId } = requireWorkspace(workspace);
    return await this.projectRepository.findOne({
      id,
      workspace: workspaceId,
      $or: [{ trashedAt: null }, { trashedAt: { $gt: trashCutoff() } }],
    });
  }

  @PreAuthorize('create', Project)
  async create(workspace: Workspace | null, input: CreateProjectInput) {
    const { id: workspaceId } = requireWorkspace(workspace);
    return await this.em.transactional(async (em) => {
      const actor = getAuditActor();
      const { customFields, ...fields } = input;
      const project = this.projectRepository.create({
        ...fields,
        workspace: workspaceId,
        createdBy: actor,
        lastModifiedAt: new Date(),
        lastModifiedBy: actor,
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

  @PreAuthorize('update', Project)
  async update(
    workspace: Workspace | null,
    id: string,
    input: UpdateProjectInput,
  ): Promise<Project> {
    const { id: workspaceId } = requireWorkspace(workspace);
    return await retryOnDeadlock(() =>
      this.em.transactional(
        async (em) => {
          const project = await this.findForWrite(workspaceId, id);
          authorize('update', project);
          if (project.archivedAt || project.trashedAt) {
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
          return this.projectRepository.assign(
            project,
            {
              ...fields,
              lastModifiedAt: new Date(),
              lastModifiedBy: getAuditActor(),
            },
            { ignoreUndefined: true },
          );
        },
        { clear: true },
      ),
    );
  }

  @PreAuthorize('update', Project)
  async archiveProject(workspace: Workspace | null, id: string) {
    const { id: workspaceId } = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const project = await this.findForWrite(workspaceId, id);
      if (project.trashedAt) {
        throw new ConflictException('Restore this project before archiving it');
      }
      if (!project.archivedAt) {
        const actor = getAuditActor();
        project.archivedAt = new Date();
        project.archivedBy = actor;
        project.lastModifiedAt = new Date();
        project.lastModifiedBy = actor;
      }
      return project;
    });
  }

  @PreAuthorize('delete', Project)
  async deleteProject(workspace: Workspace | null, id: string) {
    const { id: workspaceId } = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const project = await this.findForWrite(workspaceId, id);
      if (!project.trashedAt) {
        const actor = getAuditActor();
        project.trashedAt = new Date();
        project.trashedBy = actor;
        project.lastModifiedAt = new Date();
        project.lastModifiedBy = actor;
      }
      return project.id;
    });
  }

  @PreAuthorize(
    ({ ability }) =>
      ability.can('update', Project) || ability.can('delete', Project),
  )
  async unarchiveProject(workspace: Workspace | null, id: string) {
    const { id: workspaceId } = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const project = await this.findForWrite(workspaceId, id);
      authorize(project.trashedAt ? 'delete' : 'update', Project);
      if (project.trashedAt && project.trashedAt <= trashCutoff()) {
        throw new ConflictException('The project recovery period has expired');
      }
      if (project.trashedAt || project.archivedAt) {
        project.trashedAt = null;
        project.trashedBy = null;
        project.archivedAt = null;
        project.archivedBy = null;
        project.lastModifiedAt = new Date();
        project.lastModifiedBy = getAuditActor();
      }
      return project;
    });
  }

  async purgeDeletedProjects(): Promise<void> {
    await this.em.transactional(async (em) => {
      const projects = await this.projectRepository.find(
        { trashedAt: { $lte: trashCutoff() } },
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
      await this.projectRepository.nativeDelete({ id: { $in: ids } });
    });
  }

  async requireAssignable(
    workspaceId: string,
    id: string | null | undefined,
  ): Promise<Project | null> {
    if (id == null) {
      return null;
    }
    const project = await this.projectRepository.findOne(
      { id, workspace: workspaceId, trashedAt: null, archivedAt: null },
      { lockMode: LockMode.PESSIMISTIC_READ },
    );
    if (!project) {
      throw new BadRequestException('Project is unavailable in this workspace');
    }
    return project;
  }

  private async findForWrite(workspaceId: string, id: string) {
    const project = await this.projectRepository.findOne(
      { id, workspace: workspaceId },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    return project;
  }
}
