import { EntityManager, LockMode } from '@mikro-orm/core';
import { WorkspaceRepository } from '@nest-boot/auth';
import { authorize, PreAuthorize, Workspace } from '@nest-boot/auth';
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

import { IssueStatusConnection } from '../dtos/issue-status.connection.js';
import type { IssueStatusConnectionArgs } from '../dtos/issue-status-connection.args.js';
import type { IssueStatusCreateInput } from '../dtos/issue-status-create.input.js';
import type { IssueStatusMoveInput } from '../dtos/issue-status-move.input.js';
import type { IssueStatusUpdateInput } from '../dtos/issue-status-update.input.js';
import { IssueStatus } from '../entities/issue-status.entity.js';
import { IssueStatusType } from '../enums/issue-status-type.enum.js';
import { IssueStatusRepository } from '../repositories/issue-status.repository.js';

const statusTypes = Object.values(IssueStatusType);

@Injectable()
export class IssueStatusService {
  constructor(
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly cm: ConnectionManager,
    private readonly em: EntityManager,
    private readonly issueStatusRepository: IssueStatusRepository,
  ) {}

  @PreAuthorize('read', IssueStatus)
  async list(
    workspace: Workspace | null,
    args: IssueStatusConnectionArgs,
    workspaceId = workspace?.id,
  ) {
    const { id } = requireWorkspace(workspace);
    return await this.cm.find(
      IssueStatusConnection,
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'position',
          direction: OrderDirection.ASC,
        },
      },
      { where: { $and: [{ workspace: id }, { workspace: workspaceId }] } },
    );
  }

  async create(workspace: Workspace | null, input: IssueStatusCreateInput) {
    return await this.editStatuses(workspace, (em, statuses, workspaceId) => {
      if (statuses.length >= 50) {
        throw new ConflictException(
          'A workspace can have up to 50 issue statuses',
        );
      }
      this.requireAvailableName(statuses, input.name);
      const typeIndex = statusTypes.indexOf(input.type);
      const nextCategory = statuses.findIndex(
        (status) => statusTypes.indexOf(status.type) > typeIndex,
      );
      const position = this.allocatePosition(
        statuses,
        nextCategory === -1 ? statuses.length : nextCategory,
      );
      const status = this.issueStatusRepository.create({
        ...input,
        workspace: workspaceId,
        position,
      });
      em.persist(status);
      return status;
    });
  }

  async update(
    workspace: Workspace | null,
    id: string,
    input: IssueStatusUpdateInput,
  ): Promise<IssueStatus> {
    return await this.editStatuses(workspace, (_em, statuses) => {
      const status = statuses.find((item) => item.id === id);
      if (!status) {
        throw new NotFoundException('Issue status not found');
      }
      if (input.name !== undefined) {
        this.requireAvailableName(
          statuses.filter((item) => item !== status),
          input.name,
        );
      }
      return this.issueStatusRepository.assign(status, input, {
        ignoreUndefined: true,
      });
    });
  }

  async move(
    workspace: Workspace | null,
    id: string,
    { afterId, beforeId }: IssueStatusMoveInput,
  ) {
    const anchorId = beforeId ?? afterId;
    if (!anchorId || (beforeId != null && afterId != null) || anchorId === id) {
      throw new BadRequestException(
        'Provide one other status as a move anchor',
      );
    }
    return await this.editStatuses(workspace, (_em, statuses) => {
      const status = statuses.find((item) => item.id === id);
      if (!status) {
        throw new NotFoundException('Issue status not found');
      }
      const anchorIndex = statuses.findIndex((item) => item.id === anchorId);
      const anchor = statuses[anchorIndex];
      if (anchor?.type !== status.type) {
        throw new BadRequestException(
          'The move anchor must be in the same status category',
        );
      }
      const targetIndex = anchorIndex + (afterId == null ? 0 : 1);
      // If the target gap touches the item, its position is already correct.
      if (
        statuses[targetIndex - 1] !== status &&
        statuses[targetIndex] !== status
      ) {
        status.position = this.allocatePosition(statuses, targetIndex);
      }
      return status;
    });
  }

  private async editStatuses<T>(
    workspace: Workspace | null,
    edit: (
      em: EntityManager,
      statuses: IssueStatus[],
      workspaceId: string,
    ) => T,
  ): Promise<T> {
    const current = requireWorkspace(workspace);
    authorize('update', current);
    return await this.em.transactional(async (em) => {
      await this.workspaceRepository.findOneOrFail(current.id, {
        lockMode: LockMode.PESSIMISTIC_WRITE,
      });
      const statuses = await this.issueStatusRepository.find(
        { workspace: current.id },
        { orderBy: { position: 'asc', id: 'asc' } },
      );
      return edit(em, statuses, current.id);
    });
  }

  async resolveForCreation(
    workspaceId: string,
    statusId?: string,
  ): Promise<IssueStatus> {
    if (statusId !== undefined) {
      return await this.requireInWorkspace(workspaceId, statusId);
    }
    const triage = await this.findFirstByTypes(workspaceId, [
      IssueStatusType.TRIAGE,
    ]);
    if (!triage) {
      throw new BadRequestException(
        'Configure a triage status or specify a status ID',
      );
    }
    return triage;
  }

  async requireInWorkspace(
    workspaceId: string,
    id: string,
  ): Promise<IssueStatus> {
    const status = await this.issueStatusRepository.findOne({
      workspace: workspaceId,
      id,
    });
    if (!status) {
      throw new BadRequestException('State does not belong to this workspace');
    }
    return status;
  }

  async findFirstByTypes(
    workspaceId: string,
    types: readonly IssueStatusType[],
  ): Promise<IssueStatus | null> {
    const statuses = await this.issueStatusRepository.find(
      {
        workspace: workspaceId,
        archivedAt: null,
        type: { $in: [...types] },
      },
      { orderBy: { position: 'asc', id: 'asc' } },
    );
    return (
      types
        .map((type) => statuses.find((status) => status.type === type))
        .find((status) => status !== undefined) ?? null
    );
  }

  private requireAvailableName(statuses: IssueStatus[], name: string): void {
    if (
      statuses.some(
        (status) => status.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      throw new ConflictException(
        'A issue status with that name already exists',
      );
    }
  }

  private allocatePosition(statuses: IssueStatus[], index: number) {
    const [position] = generatePositions(
      statuses[index - 1]?.position,
      statuses[index]?.position,
    );
    return position;
  }
}
