import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { AgentConversation } from '../entities/agent-conversation.entity.js';

export const agentConversationConnectionDefinition = new ConnectionBuilder(
  AgentConversation,
)
  .addField({
    field: 'updated_at',
    replacement: 'updatedAt',
    type: 'datetime',
    sortable: true,
  })
  .build();
