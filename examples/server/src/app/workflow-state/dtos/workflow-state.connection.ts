import { ObjectType } from '@nest-boot/graphql';

import { workflowStateConnectionDefinition } from '../connections/workflow-state.connection-definition.js';

@ObjectType({
  description:
    'A paginated connection of workspace workflow states and pagination metadata.',
})
export class WorkflowStateConnection
  extends workflowStateConnectionDefinition.Connection {}
