import {
  EntityManager,
  LockMode,
  raw,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { PreAuthorize, type Workspace } from '@nest-boot/auth';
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
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import type { CreateProjectLabelInput } from '../dtos/create-project-label.input.js';
import { ProjectLabelConnection } from '../dtos/project-label.connection.js';
import type { ProjectLabelConnectionArgs } from '../dtos/project-label-connection.args.js';
import type { SetProjectLabelsInput } from '../dtos/set-project-labels.input.js';
import type { UpdateProjectLabelInput } from '../dtos/update-project-label.input.js';
import { ProjectLabel } from '../entities/project-label.entity.js';
import { ProjectLabelRepository } from '../repositories/project-label.repository.js';
import { ProjectLabelAssignmentRepository } from '../repositories/project-label-assignment.repository.js';

@Injectable()
export class ProjectLabelService {
  constructor(
    private readonly em: EntityManager,
    private readonly projectLabelRepository: ProjectLabelRepository,
    private readonly projectLabelAssignmentRepository: ProjectLabelAssignmentRepository,
    private readonly cm: ConnectionManager,
    private readonly projectService: ProjectService,
  ) {}

  @PreAuthorize('read', ProjectLabel)
  async list(
    workspace: Workspace | null,
    args: ProjectLabelConnectionArgs,
    project?: Project,
  ) {
    const { id } = requireWorkspace(workspace);
    const links = project
      ? this.projectLabelAssignmentRepository
          .createQueryBuilder()
          .select(raw('label_id'))
          .where({ workspace: id, project: { id: project.id, workspace: id } })
          .toRaw()
      : null;
    return await this.cm.find(
      ProjectLabelConnection,
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'name',
          direction: OrderDirection.ASC,
        },
      },
      {
        where: {
          workspace: id,
          ...(links && { id: { $in: links } }),
        },
      },
    );
  }

  @PreAuthorize('read', ProjectLabel)
  async get(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.projectLabelRepository.findOne({
      id,
      workspace: current.id,
    });
  }

  @PreAuthorize('create', ProjectLabel)
  async create(workspace: Workspace | null, input: CreateProjectLabelInput) {
    const current = requireWorkspace(workspace);
    return await this.save((em) => {
      const actor = getAuditActor();
      const label = this.projectLabelRepository.create({
        ...input,
        workspace: current.id,
        createdBy: actor,
        lastModifiedAt: new Date(),
        lastModifiedBy: actor,
      });
      em.persist(label);
      return label;
    });
  }

  @PreAuthorize('update', ProjectLabel)
  async update(
    workspace: Workspace | null,
    id: string,
    input: UpdateProjectLabelInput,
  ): Promise<ProjectLabel> {
    const current = requireWorkspace(workspace);
    return await this.save(async () => {
      const label = await this.findForWrite(current.id, id);
      return this.projectLabelRepository.assign(
        label,
        {
          ...input,
          lastModifiedAt: new Date(),
          lastModifiedBy: getAuditActor(),
        },
        { ignoreUndefined: true },
      );
    });
  }

  @PreAuthorize('delete', ProjectLabel)
  async delete(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async (em) => {
      const label = await this.findForWrite(current.id, id);
      em.remove(label);
      return label.id;
    });
  }

  @PreAuthorize('update', Project)
  @PreAuthorize('read', ProjectLabel)
  async setProjectLabels(
    workspace: Workspace | null,
    input: SetProjectLabelsInput,
  ) {
    const current = requireWorkspace(workspace);
    const ids = [...new Set(input.labelIds)];

    return await this.em.transactional(async (em) => {
      const project = await this.projectService.requireWritableProject(
        current.id,
        input.projectId,
      );
      const labels = await this.projectLabelRepository.find(
        { id: { $in: ids }, workspace: current.id },
        { lockMode: LockMode.PESSIMISTIC_READ, orderBy: { id: 'ASC' } },
      );
      if (labels.length !== ids.length) {
        throw new BadRequestException(
          'A label is unavailable in this workspace',
        );
      }

      const links = await this.projectLabelAssignmentRepository.find({
        workspace: current.id,
        project: { id: project.id, workspace: current.id },
      });
      const linked = new Set(links.map((link) => link.label.id));
      const requested = new Set(ids);
      for (const link of links) {
        if (!requested.has(link.label.id)) {
          em.remove(link);
        }
      }
      for (const label of labels) {
        if (!linked.has(label.id)) {
          em.persist(
            this.projectLabelAssignmentRepository.create({
              workspace: current.id,
              project,
              label,
            }),
          );
        }
      }
      return labels;
    });
  }

  private async findForWrite(workspaceId: string, id: string) {
    const label = await this.projectLabelRepository.findOne(
      { id, workspace: workspaceId },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!label) {
      throw new NotFoundException('Label not found');
    }
    return label;
  }

  private async save<T>(
    write: (em: EntityManager) => T | Promise<T>,
  ): Promise<T> {
    try {
      return await this.em.transactional(write);
    } catch (error) {
      if (error instanceof UniqueConstraintViolationException) {
        throw new ConflictException('A label with that name already exists');
      }
      throw error;
    }
  }
}
