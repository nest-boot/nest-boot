import { EntityManager, LockMode } from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { generatePositions } from '@nest-boot/database';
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

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

import { ProjectStatusConnection } from '../dtos/project-status.connection.js';
import type { ProjectStatusConnectionArgs } from '../dtos/project-status-connection.args.js';
import type { ProjectStatusCreateInput } from '../dtos/project-status-create.input.js';
import type { ProjectStatusMoveInput } from '../dtos/project-status-move.input.js';
import type { ProjectStatusUpdateInput } from '../dtos/project-status-update.input.js';
import { ProjectStatus } from '../entities/project-status.entity.js';
import { ProjectStatusType } from '../enums/project-status-type.enum.js';
import { ProjectStatusRepository } from '../repositories/project-status.repository.js';

const statusTypes = Object.values(ProjectStatusType);
const statusOrder = { position: 'asc', id: 'asc' } as const;

@Injectable()
export class ProjectStatusService {
  constructor(
    private readonly cm: ConnectionManager,
    private readonly em: EntityManager,
    private readonly projectStatusRepository: ProjectStatusRepository,
  ) {}

  @PreAuthorize('read', ProjectStatus)
  async list(
    workspace: Workspace | null,
    { includeArchived, ...args }: ProjectStatusConnectionArgs,
    workspaceId = workspace?.id,
  ) {
    const { id } = requireWorkspace(workspace);
    return await this.cm.find(
      ProjectStatusConnection,
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'position',
          direction: OrderDirection.ASC,
        },
      },
      {
        where: {
          $and: [{ workspace: id }, { workspace: workspaceId }],
          ...(includeArchived ? {} : { archivedAt: null }),
        },
      },
    );
  }

  async create(workspace: Workspace | null, input: ProjectStatusCreateInput) {
    return await this.editStatuses(workspace, (em, statuses, workspaceId) => {
      if (statuses.length >= 50) {
        throw new ConflictException(
          'A workspace can have up to 50 project statuses',
        );
      }
      this.requireAvailableName(statuses, input.name);
      const typeIndex = statusTypes.indexOf(input.type);
      const nextCategory = statuses.findIndex(
        (status) => statusTypes.indexOf(status.type) > typeIndex,
      );
      const status = this.projectStatusRepository.create({
        ...input,
        workspace: workspaceId,
        position: this.allocatePosition(
          statuses,
          nextCategory === -1 ? statuses.length : nextCategory,
        ),
      });
      em.persist(status);
      return status;
    });
  }

  async update(
    workspace: Workspace | null,
    id: string,
    input: ProjectStatusUpdateInput,
  ) {
    return await this.editStatuses(workspace, (_em, statuses) => {
      const status = this.requireStatus(statuses, id);
      if (input.name !== undefined) {
        this.requireAvailableName(
          statuses.filter((item) => item !== status),
          input.name,
        );
      }
      return this.projectStatusRepository.assign(status, input, {
        ignoreUndefined: true,
      });
    });
  }

  async move(
    workspace: Workspace | null,
    id: string,
    { afterId, beforeId }: ProjectStatusMoveInput,
  ) {
    const anchorId = beforeId ?? afterId;
    if (!anchorId || (beforeId != null && afterId != null) || anchorId === id) {
      throw new BadRequestException(
        'Provide one other project status as a move anchor',
      );
    }
    return await this.editStatuses(workspace, (_em, statuses) => {
      const status = this.requireStatus(statuses, id);
      const anchorIndex = statuses.findIndex((item) => item.id === anchorId);
      const anchor = statuses[anchorIndex];
      if (
        status.archivedAt ||
        anchor?.type !== status.type ||
        anchor.archivedAt
      ) {
        throw new BadRequestException(
          'Move an active project status relative to another active status of the same category',
        );
      }
      const targetIndex = anchorIndex + (afterId == null ? 0 : 1);
      if (
        statuses[targetIndex - 1] !== status &&
        statuses[targetIndex] !== status
      ) {
        status.position = this.allocatePosition(statuses, targetIndex);
      }
      return status;
    });
  }

  async archive(workspace: Workspace | null, id: string) {
    return await this.editStatuses(
      workspace,
      async (em, statuses, workspaceId) => {
        const status = this.requireStatus(statuses, id);
        if (status.archivedAt) {
          return status;
        }
        if (
          !statuses.some(
            (item) =>
              item !== status && item.type === status.type && !item.archivedAt,
          )
        ) {
          throw new ConflictException(
            'Keep at least one active project status in each category',
          );
        }
        await em.lock(status, LockMode.PESSIMISTIC_WRITE);
        if (
          await this.projectStatusRepository.hasActiveProjects(workspaceId, id)
        ) {
          throw new ConflictException(
            'Move active projects to another status before archiving this status',
          );
        }
        status.archivedAt = new Date();
        return status;
      },
    );
  }

  async unarchive(workspace: Workspace | null, id: string) {
    return await this.editStatuses(workspace, (_em, statuses) => {
      const status = this.requireStatus(statuses, id);
      status.archivedAt = null;
      return status;
    });
  }

  async requireAssignable(workspaceId: string, id: string) {
    const status = await this.projectStatusRepository.findOne(
      { workspace: workspaceId, id, archivedAt: null },
      { lockMode: LockMode.PESSIMISTIC_READ },
    );
    if (!status) {
      throw new BadRequestException(
        'Project status is unavailable in this workspace',
      );
    }
    return status;
  }

  async requireFirstActive(
    workspaceId: string,
    type = ProjectStatusType.BACKLOG,
  ) {
    const status = await this.projectStatusRepository.findOne(
      { workspace: workspaceId, type, archivedAt: null },
      { orderBy: statusOrder, lockMode: LockMode.PESSIMISTIC_READ },
    );
    if (!status) {
      throw new ConflictException(
        'No active project status exists in this category',
      );
    }
    return status;
  }

  async statusForRestore(workspaceId: string, id: string) {
    const status = await this.projectStatusRepository.findOneOrFail(
      { workspace: workspaceId, id },
      { lockMode: LockMode.PESSIMISTIC_READ },
    );
    return status.archivedAt
      ? await this.requireFirstActive(workspaceId, status.type)
      : status;
  }

  private async editStatuses<T>(
    workspace: Workspace | null,
    edit: (
      em: EntityManager,
      statuses: ProjectStatus[],
      workspaceId: string,
    ) => T | Promise<T>,
  ): Promise<T> {
    const current = requireWorkspace(workspace);
    authorize('write', ProjectStatus);
    return await this.em.transactional(async (em) => {
      await this.projectStatusRepository.lockWorkspaceConfiguration(current.id);
      const statuses = await this.projectStatusRepository.find(
        { workspace: current.id },
        { orderBy: statusOrder },
      );
      return await edit(em, statuses, current.id);
    });
  }

  private requireStatus(statuses: ProjectStatus[], id: string) {
    const status = statuses.find((item) => item.id === id);
    if (!status) {
      throw new NotFoundException('Project status not found');
    }
    return status;
  }

  private requireAvailableName(statuses: ProjectStatus[], name: string) {
    if (
      statuses.some(
        (status) => status.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      throw new ConflictException(
        'A project status with that name already exists',
      );
    }
  }

  private allocatePosition(statuses: ProjectStatus[], index: number) {
    const [position] = generatePositions(
      statuses[index - 1]?.position,
      statuses[index]?.position,
    );
    return position;
  }
}
