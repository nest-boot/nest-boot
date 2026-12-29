import { EntityManager, LockMode } from '@mikro-orm/core';
import {
  authorize,
  PreAuthorize,
  type Workspace,
  WorkspaceRepository,
} from '@nest-boot/auth';
import { generatePositions } from '@nest-boot/database';
import { OrderDirection } from '@nest-boot/graphql-connection';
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
    private readonly em: EntityManager,
    private readonly issueStatusRepository: IssueStatusRepository,
  ) {}

  @PreAuthorize('read', IssueStatus)
  async list(
    workspace: Workspace | null,
    { includeArchived, ...args }: IssueStatusConnectionArgs,
    workspaceId = workspace?.id,
  ) {
    const { id } = requireWorkspace(workspace);
    return await IssueStatusConnection.find(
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

  async create(workspace: Workspace | null, input: IssueStatusCreateInput) {
    return await this.editStatuses(workspace, (em, statuses, workspaceId) =>
      this.addStatus(em, statuses, workspaceId, input),
    );
  }

  async ensureTriageStatus(workspace: Workspace) {
    await this.editStatuses(workspace, (em, statuses, workspaceId) => {
      if (
        statuses.some(
          ({ type, archivedAt }) =>
            type === IssueStatusType.TRIAGE && !archivedAt,
        )
      ) {
        return;
      }
      const names = new Set(statuses.map(({ name }) => name.toLowerCase()));
      let name = 'Triage';
      for (let n = 2; names.has(name.toLowerCase()); n++) {
        name = 'Triage ' + String(n);
      }
      this.addStatus(em, statuses, workspaceId, {
        type: IssueStatusType.TRIAGE,
        name,
      });
    });
  }

  private addStatus(
    em: EntityManager,
    statuses: IssueStatus[],
    workspaceId: string,
    input: IssueStatusCreateInput,
  ) {
    if (input.type === IssueStatusType.DUPLICATE) {
      throw new ConflictException('Duplicate is a reserved status');
    }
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
  }

  async update(
    workspace: Workspace | null,
    id: string,
    input: IssueStatusUpdateInput,
  ): Promise<IssueStatus> {
    return await this.editStatuses(workspace, (_em, statuses) => {
      const status = statuses.find((item) => item.id === id);
      if (!status || status.archivedAt) {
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
      if (!status || status.archivedAt) {
        throw new NotFoundException('Issue status not found');
      }
      const anchorIndex = statuses.findIndex((item) => item.id === anchorId);
      const anchor = statuses[anchorIndex];
      if (anchor?.type !== status.type || anchor.archivedAt) {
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

  async setArchived(
    workspace: Workspace | null,
    id: string,
    archived: boolean,
  ) {
    return await this.editStatuses(
      workspace,
      async (_em, statuses, workspaceId) => {
        const status = statuses.find((item) => item.id === id);
        if (!status) {
          throw new NotFoundException('Issue status not found');
        }
        if (!archived) {
          status.archivedAt = null;
          return status;
        }
        if (status.archivedAt) {
          return status;
        }
        if (
          status.type === IssueStatusType.DUPLICATE ||
          status.type === IssueStatusType.TRIAGE
        ) {
          throw new ConflictException(
            'Reserved issue statuses cannot be archived',
          );
        }
        if (
          !statuses.some(
            (item) =>
              item !== status && item.type === status.type && !item.archivedAt,
          )
        ) {
          throw new ConflictException(
            'Keep at least one active issue status in each category',
          );
        }
        const defaultId =
          (await this.issueStatusRepository.configuredDefaultId(workspaceId)) ??
          statuses.find(
            (item) => item.type === IssueStatusType.BACKLOG && !item.archivedAt,
          )?.id;
        if (status.id === defaultId) {
          throw new ConflictException(
            'Choose a different default issue status first',
          );
        }
        // Issue assignment and restoration hold the shared workspace lock.
        if (await this.issueStatusRepository.hasActiveIssues(workspaceId, id)) {
          throw new ConflictException(
            'Move active issues to another status before archiving this status',
          );
        }
        status.archivedAt = new Date();
        return status;
      },
    );
  }

  private async editStatuses<T>(
    workspace: Workspace | null,
    edit: (
      em: EntityManager,
      statuses: IssueStatus[],
      workspaceId: string,
    ) => T | Promise<T>,
  ): Promise<T> {
    const current = requireWorkspace(workspace);
    authorize('write', IssueStatus);
    return await this.em.transactional(async (em) => {
      await this.workspaceRepository.findOneOrFail(current.id, {
        lockMode: LockMode.PESSIMISTIC_WRITE,
      });
      const statuses = await this.issueStatusRepository.find(
        { workspace: current.id },
        { orderBy: { position: 'asc', id: 'asc' } },
      );
      return await edit(em, statuses, current.id);
    });
  }

  async defaultForWorkspace(workspace: string, statusId?: string) {
    if (!statusId) {
      return await this.requireFirst(workspace, IssueStatusType.BACKLOG);
    }
    const status = await this.issueStatusRepository.findOne({
      workspace,
      id: statusId,
      archivedAt: null,
      type: { $in: [IssueStatusType.BACKLOG, IssueStatusType.UNSTARTED] },
    });
    if (!status) {
      throw new BadRequestException(
        'Choose an active Backlog or Unstarted status in this workspace',
      );
    }
    return status;
  }

  async resolveForIssue(
    workspace: string,
    statusId: string | undefined,
    cycleId: string | null | undefined,
    triageEnabled: boolean,
    current?: IssueStatus,
    defaultId?: string,
  ): Promise<IssueStatus> {
    if (statusId !== undefined) {
      const status = await this.issueStatusRepository.findOne({
        workspace,
        id: statusId,
        archivedAt: null,
      });
      if (!status) {
        throw new BadRequestException(
          'Status is unavailable in this workspace',
        );
      }
      if (
        status.type === IssueStatusType.DUPLICATE &&
        current?.type !== IssueStatusType.DUPLICATE
      ) {
        throw new BadRequestException(
          'Mark the issue as a duplicate of an original issue',
        );
      }
      if (
        status.type === IssueStatusType.TRIAGE &&
        !triageEnabled &&
        current?.id !== status.id
      ) {
        throw new ConflictException('Triage is disabled');
      }
      return status;
    }
    if (current && (!cycleId || current.type !== IssueStatusType.BACKLOG)) {
      return current;
    }
    if (!cycleId || defaultId) {
      const status = await this.defaultForWorkspace(workspace, defaultId);
      if (!cycleId || status.type === IssueStatusType.UNSTARTED) {
        return status;
      }
    }
    return await this.requireFirst(workspace, IssueStatusType.UNSTARTED);
  }

  async requireFirst(
    workspace: string,
    ...types: IssueStatusType[]
  ): Promise<IssueStatus> {
    const status = await this.issueStatusRepository.findOne(
      { workspace, archivedAt: null, type: { $in: types } },
      { orderBy: { position: 'asc', id: 'asc' } },
    );
    if (!status) {
      throw new ConflictException('No active issue status for this action');
    }
    return status;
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
