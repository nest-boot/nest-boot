import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { AgentMessage } from '../entities/agent-message.entity.js';

export const agentMessageConnectionDefinition = new ConnectionBuilder(
  AgentMessage,
)
  .addField({ field: 'createdAt', type: 'date', sortable: true })
  .build();
