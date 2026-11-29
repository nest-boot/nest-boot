import { ArgsType } from '@nest-boot/graphql';

import { agentConversationConnectionDefinition } from '../connections/agent-conversation.connection-definition.js';

@ArgsType()
export class AgentConversationConnectionArgs
  extends agentConversationConnectionDefinition.ConnectionArgs {}
