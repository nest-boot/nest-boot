import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { AgentMessage } from '../entities/agent-message.entity.js';

export const agentMessageConnectionDefinition = new ConnectionBuilder(
  AgentMessage,
)
  .addField({
    field: 'created_at',
    replacement: 'createdAt',
    type: 'datetime',
    sortable: true,
  })
  .build();
