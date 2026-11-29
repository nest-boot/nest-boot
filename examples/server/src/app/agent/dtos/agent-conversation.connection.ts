import { ObjectType } from '@nest-boot/graphql';

import { agentConversationConnectionDefinition } from '../connections/agent-conversation.connection-definition.js';

@ObjectType()
export class AgentConversationConnection
  extends agentConversationConnectionDefinition.Connection {}
