import {
  ChangeSetType,
  EntityManager,
  type EventSubscriber,
  type FlushEventArgs,
} from '@mikro-orm/core';
import { Workspace } from '@nest-boot/auth';
import { generatePositions } from '@nest-boot/database';
import { Injectable } from '@nestjs/common';

import { WorkflowState } from '../entities/workflow-state.entity.js';
import { WorkflowStateType } from '../enums/workflow-state-type.enum.js';

const defaultStates = [
  { name: 'Backlog', type: WorkflowStateType.BACKLOG },
  { name: 'Todo', type: WorkflowStateType.UNSTARTED },
  { name: 'In progress', type: WorkflowStateType.STARTED },
  { name: 'Done', type: WorkflowStateType.COMPLETED },
  { name: 'Canceled', type: WorkflowStateType.CANCELED },
];
const defaultPositions = generatePositions(
  undefined,
  undefined,
  defaultStates.length,
);

@Injectable()
export class WorkspaceStatesSubscriber implements EventSubscriber {
  constructor(em: EntityManager) {
    em.getEventManager().registerSubscriber(this);
  }

  onFlush({ em, uow }: FlushEventArgs): void {
    for (const { entity, type } of uow.getChangeSets()) {
      if (type !== ChangeSetType.CREATE || !(entity instanceof Workspace)) {
        continue;
      }
      for (const [index, state] of defaultStates.entries()) {
        const workflowState = em.create(WorkflowState, {
          ...state,
          workspace: entity,
          position: defaultPositions[index],
        });
        uow.computeChangeSet(workflowState);
      }
    }
  }
}
