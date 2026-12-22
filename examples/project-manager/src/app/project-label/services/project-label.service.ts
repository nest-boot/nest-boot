import {
  EntityManager,
  LockMode,
  raw,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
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
import { resolveLabelChanges } from '@/app/common/utils/resolve-label-changes.util.js';
import type { Project } from '@/app/project/entities/project.entity.js';

import { ProjectLabelConnection } from '../dtos/project-label.connection.js';
import type { ProjectLabelConnectionArgs } from '../dtos/project-label-connection.args.js';
import type { ProjectLabelCreateInput } from '../dtos/project-label-create.input.js';
import type { ProjectLabelUpdateInput } from '../dtos/project-label-update.input.js';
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
  async create(workspace: Workspace | null, input: ProjectLabelCreateInput) {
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
    input: ProjectLabelUpdateInput,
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

  async applyChanges(
    project: Project,
    toAdd: string[] = [],
    toRemove: string[] = [],
  ) {
    if (!toAdd.length && !toRemove.length) {
      return;
    }
    authorize('read', ProjectLabel);
    const workspace = project.workspace.id;
    const links = await this.projectLabelAssignmentRepository.find({
      workspace,
      project: { id: project.id, workspace },
    });
    const { add, remove } = resolveLabelChanges(links, toAdd, toRemove);
    if (add.length) {
      const labels = await this.projectLabelRepository.find(
        { id: { $in: add }, workspace },
        { lockMode: LockMode.PESSIMISTIC_READ, orderBy: { id: 'ASC' } },
      );
      if (labels.length !== add.length) {
        throw new BadRequestException(
          'A label is unavailable in this workspace',
        );
      }
      for (const label of labels) {
        this.em.persist(
          this.projectLabelAssignmentRepository.create({
            workspace,
            project,
            label,
          }),
        );
      }
    }
    for (const link of remove) {
      this.em.remove(link);
    }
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
