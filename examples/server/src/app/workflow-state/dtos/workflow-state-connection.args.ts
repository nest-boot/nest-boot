import { ArgsType } from '@nest-boot/graphql';

import { workflowStateConnectionDefinition } from '../connections/workflow-state.connection-definition.js';

@ArgsType()
export class WorkflowStateConnectionArgs
  extends workflowStateConnectionDefinition.ConnectionArgs {}
