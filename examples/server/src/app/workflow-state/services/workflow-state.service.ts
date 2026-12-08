import { EntityManager, LockMode } from '@mikro-orm/core';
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

import type { CreateWorkflowStateInput } from '../dtos/create-workflow-state.input.js';
import type { MoveWorkflowStateInput } from '../dtos/move-workflow-state.input.js';
import type { UpdateWorkflowStateInput } from '../dtos/update-workflow-state.input.js';
import { WorkflowStateConnection } from '../dtos/workflow-state.connection.js';
import type { WorkflowStateConnectionArgs } from '../dtos/workflow-state-connection.args.js';
import { WorkflowState } from '../entities/workflow-state.entity.js';
import { WorkflowStateType } from '../enums/workflow-state-type.enum.js';
import { WorkflowStateRepository } from '../repositories/workflow-state.repository.js';

const stateTypes = Object.values(WorkflowStateType);

@Injectable()
export class WorkflowStateService {
  constructor(
    private readonly cm: ConnectionManager,
    private readonly em: EntityManager,
    private readonly workflowStateRepository: WorkflowStateRepository,
  ) {}

  @PreAuthorize('read', WorkflowState)
  async list(
    workspace: Workspace | null,
    args: WorkflowStateConnectionArgs,
    workspaceId = workspace?.id,
  ) {
    const { id } = requireWorkspace(workspace);
    return await this.cm.find(
      WorkflowStateConnection,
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

  async create(workspace: Workspace | null, input: CreateWorkflowStateInput) {
    return await this.editWorkflow(workspace, (em, states, workspaceId) => {
      if (states.length >= 50) {
        throw new ConflictException('A workflow can have up to 50 states');
      }
      this.requireAvailableName(states, input.name);
      const typeIndex = stateTypes.indexOf(input.type);
      const nextCategory = states.findIndex(
        (state) => stateTypes.indexOf(state.type) > typeIndex,
      );
      const position = this.allocatePosition(
        states,
        nextCategory === -1 ? states.length : nextCategory,
      );
      const state = this.workflowStateRepository.create({
        ...input,
        workspace: workspaceId,
        position,
      });
      em.persist(state);
      return state;
    });
  }

  async update(
    workspace: Workspace | null,
    id: string,
    input: UpdateWorkflowStateInput,
  ): Promise<WorkflowState> {
    return await this.editWorkflow(workspace, (_em, states) => {
      const state = states.find((item) => item.id === id);
      if (!state) {
        throw new NotFoundException('Workflow state not found');
      }
      if (input.name !== undefined) {
        this.requireAvailableName(
          states.filter((item) => item !== state),
          input.name,
        );
      }
      return this.workflowStateRepository.assign(state, input, {
        ignoreUndefined: true,
      });
    });
  }

  async move(
    workspace: Workspace | null,
    id: string,
    { afterId, beforeId }: MoveWorkflowStateInput,
  ) {
    const anchorId = beforeId ?? afterId;
    if (!anchorId || (beforeId != null && afterId != null) || anchorId === id) {
      throw new BadRequestException('Provide one other state as a move anchor');
    }
    return await this.editWorkflow(workspace, (_em, states) => {
      const state = states.find((item) => item.id === id);
      if (!state) {
        throw new NotFoundException('Workflow state not found');
      }
      const anchorIndex = states.findIndex((item) => item.id === anchorId);
      const anchor = states[anchorIndex];
      if (anchor?.type !== state.type) {
        throw new BadRequestException(
          'The move anchor must be in the same workflow category',
        );
      }
      const targetIndex = anchorIndex + (afterId == null ? 0 : 1);
      // If the target gap touches the item, its position is already correct.
      if (states[targetIndex - 1] !== state && states[targetIndex] !== state) {
        state.position = this.allocatePosition(states, targetIndex);
      }
      return state;
    });
  }

  private async editWorkflow<T>(
    workspace: Workspace | null,
    edit: (
      em: EntityManager,
      states: WorkflowState[],
      workspaceId: string,
    ) => T,
  ): Promise<T> {
    const current = requireWorkspace(workspace);
    authorize('update', current);
    return await this.em.transactional(async (em) => {
      await em.findOneOrFail(Workspace, current.id, {
        lockMode: LockMode.PESSIMISTIC_WRITE,
      });
      const states = await this.workflowStateRepository.find(
        { workspace: current.id },
        { orderBy: { position: 'asc', id: 'asc' } },
      );
      return edit(em, states, current.id);
    });
  }

  async requireInWorkspace(
    workspaceId: string,
    id: string,
  ): Promise<WorkflowState> {
    const state = await this.workflowStateRepository.findOne({
      workspace: workspaceId,
      id,
    });
    if (!state) {
      throw new BadRequestException('State does not belong to this workspace');
    }
    return state;
  }

  async findFirstByTypes(
    workspaceId: string,
    types: readonly WorkflowStateType[],
  ): Promise<WorkflowState | null> {
    const states = await this.workflowStateRepository.find(
      {
        workspace: workspaceId,
        archivedAt: null,
        type: { $in: [...types] },
      },
      { orderBy: { position: 'asc', id: 'asc' } },
    );
    return (
      types
        .map((type) => states.find((state) => state.type === type))
        .find((state) => state !== undefined) ?? null
    );
  }

  private requireAvailableName(states: WorkflowState[], name: string): void {
    if (
      states.some((state) => state.name.toLowerCase() === name.toLowerCase())
    ) {
      throw new ConflictException(
        'A workflow state with that name already exists',
      );
    }
  }

  private allocatePosition(states: WorkflowState[], index: number) {
    const [position] = generatePositions(
      states[index - 1]?.position,
      states[index]?.position,
    );
    return position;
  }
}
