import { registerEnumType } from '@nest-boot/graphql';

export enum WorkflowStateType {
  TRIAGE = 'TRIAGE',
  BACKLOG = 'BACKLOG',
  UNSTARTED = 'UNSTARTED',
  STARTED = 'STARTED',
  COMPLETED = 'COMPLETED',
  CANCELED = 'CANCELED',
  DUPLICATE = 'DUPLICATE',
}

registerEnumType(WorkflowStateType, { name: 'WorkflowStateType' });
