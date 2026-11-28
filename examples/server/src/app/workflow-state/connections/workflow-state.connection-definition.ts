import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { WorkflowState } from '../entities/workflow-state.entity.js';

export const workflowStateConnectionDefinition = new ConnectionBuilder(
  WorkflowState,
)
  .addField({
    field: 'position',
    type: 'string',
    sortable: true,
    filterable: false,
  })
  .build();
