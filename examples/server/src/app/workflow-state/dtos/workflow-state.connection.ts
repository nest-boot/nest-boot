import { ObjectType } from '@nest-boot/graphql';

import { workflowStateConnectionDefinition } from '../connections/workflow-state.connection-definition.js';

@ObjectType()
export class WorkflowStateConnection
  extends workflowStateConnectionDefinition.Connection {}
