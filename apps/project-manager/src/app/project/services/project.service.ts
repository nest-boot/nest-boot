import { EntityManager, LockMode, type ObjectQuery } from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { CustomFieldService } from '@nest-boot/custom-field';
import { OrderDirection } from '@nest-boot/graphql-connection';
import { t } from '@nest-boot/i18n';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { assertValidFilterUuids } from '@/app/common/utils/assert-valid-filter-uuids.util.js';
import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { hasLabelAssignmentFilter } from '@/app/common/utils/has-label-assignment-filter.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { retryOnDeadlock } from '@/app/common/utils/retry-on-deadlock.util.js';
import { trashCutoff } from '@/app/common/utils/trash-cutoff.util.js';
import { trashVisibility } from '@/app/common/utils/trash-visibility.util.js';
import { FileMarkdownService } from '@/app/file-markdown/services/file-markdown.service.js';
import { IssueLifecycleService } from '@/app/issue/services/issue-lifecycle.service.js';
import { ProjectLabel } from '@/app/project-label/entities/project-label.entity.js';
import { ProjectLabelService } from '@/app/project-label/services/project-label.service.js';
import type { ProjectStatus } from '@/app/project-status/entities/project-status.entity.js';
import { ProjectStatusService } from '@/app/project-status/services/project-status.service.js';

import { ProjectConnection } from '../dtos/project.connection.js';
import type { ProjectConnectionArgs } from '../dtos/project-connection.args.js';
import type { ProjectCountArgs } from '../dtos/project-count.args.js';
import type { ProjectCreateInput } from '../dtos/project-create.input.js';
import type { ProjectUpdateInput } from '../dtos/project-update.input.js';
import { Project } from '../entities/project.entity.js';
import { ProjectRepository } from '../repositories/project.repository.js';
import { assertValidProjectPriorityFilters } from '../utils/assert-valid-project-priority-filters.util.js';
import { ProjectMemberService } from './project-member.service.js';

@Injectable()
export class ProjectService {
  constructor(
    private readonly issueLifecycleService: IssueLifecycleService,
    private readonly em: EntityManager,
    private readonly projectRepository: ProjectRepository,
    private readonly projectLabelService: ProjectLabelService,
    private readonly customFieldService: CustomFieldService,
    private readonly projectStatusService: ProjectStatusService,
    private readonly fileMarkdownService: FileMarkdownService,
    private readonly projectMemberService: ProjectMemberService,
  ) {}

  @PreAuthorize('read', Project)
  async list(workspace: Workspace | null, args: ProjectConnectionArgs) {
    const { includeTrashed, includeArchived, ...connectionArgs } = args;
    const where = this.projectsWhere(workspace, {
      includeTrashed,
      includeArchived,
    });
    this.validateFilters(args);

    return await ProjectConnection.find(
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
    this.validateFilters(args);
    return await ProjectConnection.count(args, {
      where,
    });
  }

  @PreAuthorize('read', Project)
  async countStatusProjects(
    workspace: Workspace | null,
    status: ProjectStatus,
  ) {
    const args = { includeArchived: false, includeTrashed: false };
    return await ProjectConnection.countByParent(
      status,
      'projects',
      {},
      {
        where: this.projectsWhere(workspace, args),
      },
    );
  }

  validateFilters(args: Pick<ProjectCountArgs, 'query' | 'filter'>): void {
    if (hasLabelAssignmentFilter(args.filter, args.query)) {
      authorize('read', ProjectLabel);
    }
    assertValidProjectPriorityFilters(args);
    assertValidFilterUuids(
      args.filter,
      ['status.id', 'leader.id'],
      args.query,
      ['status_id', 'leader_id'],
    );
  }

  private projectsWhere(
    workspace: Workspace | null,
    {
      includeTrashed,
      includeArchived,
    }: Pick<ProjectCountArgs, 'includeTrashed' | 'includeArchived'>,
  ): ObjectQuery<Project> {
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

  private checkDates(start?: string | null, target?: string | null) {
    if (start && target && start > target) {
      throw new BadRequestException(t('project:date_order'));
    }
  }

  @PreAuthorize('create', Project)
  async create(workspace: Workspace | null, input: ProjectCreateInput) {
    const { id: workspaceId } = requireWorkspace(workspace);
    this.checkDates(input.startDate, input.targetDate);
    return await this.em.transactional(async (em) => {
      const actor = getAuditActor();
      const {
        customFields,
        statusId,
        description,
        leaderId,
        memberIdsToAdd,
        labelIdsToAdd,
        ...fields
      } = input;
      const status =
        statusId === undefined
          ? await this.projectStatusService.requireFirstActive(workspaceId)
          : await this.projectStatusService.requireAssignable(
              workspaceId,
              statusId,
            );
      const content =
        description == null
          ? null
          : await this.fileMarkdownService.persist(description);
      const project = this.projectRepository.create(
        {
          ...fields,
          description: content?.markdown ?? null,
          status,
          workspace: workspaceId,
          createdBy: actor,
          lastModifiedAt: new Date(),
          lastModifiedBy: actor,
        },
        { persist: false },
      );
      authorize('create', project);
      await this.projectMemberService.apply(project, {
        leaderId,
        memberIdsToAdd,
      });
      await this.customFieldService.applyValueChanges(
        project,
        customFields ?? [],
      );
      await this.projectLabelService.applyChanges(project, labelIdsToAdd);
      em.persist(project);
      if (content?.fileIds.length) {
        await this.fileMarkdownService.sync(project, content.fileIds);
      }
      return project;
    });
  }

  @PreAuthorize('update', Project)
  async update(
    workspace: Workspace | null,
    id: string,
    input: ProjectUpdateInput,
  ): Promise<Project> {
    const { id: workspaceId } = requireWorkspace(workspace);
    return await retryOnDeadlock(() =>
      this.em.transactional(
        async () => {
          const project = await this.requireWritableProject(workspaceId, id);
          const {
            customFields,
            statusId,
            description,
            leaderId,
            memberIdsToAdd,
            memberIdsToRemove,
            labelIdsToAdd,
            labelIdsToRemove,
            ...fields
          } = input;
          if (
            fields.startDate !== undefined ||
            fields.targetDate !== undefined
          ) {
            this.checkDates(
              fields.startDate === undefined
                ? project.startDate
                : fields.startDate,
              fields.targetDate === undefined
                ? project.targetDate
                : fields.targetDate,
            );
          }
          await this.projectMemberService.apply(project, {
            leaderId,
            memberIdsToAdd,
            memberIdsToRemove,
          });
          if (statusId !== undefined) {
            const status = await this.projectStatusService.requireAssignable(
              workspaceId,
              statusId,
            );
            this.projectRepository.assign(project, { status });
          }
          await this.projectLabelService.applyChanges(
            project,
            labelIdsToAdd,
            labelIdsToRemove,
          );
          if (customFields?.length) {
            await this.customFieldService.applyValueChanges(
              project,
              customFields,
            );
          }
          if (description !== undefined) {
            const content =
              description === null
                ? null
                : await this.fileMarkdownService.persist(description);
            project.description = content?.markdown ?? null;
            await this.fileMarkdownService.sync(
              project,
              content?.fileIds ?? [],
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
    const current = requireWorkspace(workspace);
    const workspaceId = current.id;
    return await this.em.transactional(async () => {
      const project = await this.findForWrite(workspaceId, id);
      if (project.trashedAt) {
        throw new ConflictException('Restore this project before archiving it');
      }
      if (!project.archivedAt) {
        await this.issueLifecycleService.changeProjectIssues(
          current,
          project.id,
          'archive',
        );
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
    const current = requireWorkspace(workspace);
    const workspaceId = current.id;
    return await this.em.transactional(async () => {
      const project = await this.findForWrite(workspaceId, id);
      if (!project.trashedAt) {
        await this.issueLifecycleService.changeProjectIssues(
          current,
          project.id,
          'trash',
        );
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
    const current = requireWorkspace(workspace);
    const workspaceId = current.id;
    return await this.em.transactional(async () => {
      const project = await this.findForWrite(workspaceId, id);
      authorize(project.trashedAt ? 'delete' : 'update', Project);
      if (project.trashedAt && project.trashedAt <= trashCutoff()) {
        throw new ConflictException('The project recovery period has expired');
      }
      if (project.trashedAt || project.archivedAt) {
        await this.issueLifecycleService.changeProjectIssues(
          current,
          project.id,
          'restore',
        );
        const status = await this.projectStatusService.statusForRestore(
          workspaceId,
          project.status.id,
        );
        this.projectRepository.assign(project, { status });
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
        {
          fields: ['id'],
          orderBy: { id: 'asc' },
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );
      if (projects.length === 0) {
        return;
      }
      const ids = projects.map(({ id }) => id);
      await this.projectRepository.detachIssues(ids);
      em.remove(projects);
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
      throw new NotFoundException(t('project:not_found'));
    }
    return project;
  }

  async requireWritableProject(
    workspaceId: string,
    id: string,
  ): Promise<Project> {
    const project = await this.lockActiveProject(workspaceId, id);
    authorize('update', project);
    return project;
  }

  async lockActiveProject(workspaceId: string, id: string): Promise<Project> {
    const project = await this.findForWrite(workspaceId, id);
    if (project.archivedAt || project.trashedAt) {
      throw new ConflictException('Restore this project before editing it');
    }
    return project;
  }
}
