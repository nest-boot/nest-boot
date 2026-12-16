import { ObjectType } from '@nest-boot/graphql';

import { agentConversationConnectionDefinition } from '../connections/agent-conversation.connection-definition.js';

@ObjectType({
  description:
    'A paginated connection of AI assistant conversations and pagination metadata.',
})
export class AgentConversationConnection
  extends agentConversationConnectionDefinition.Connection {}
