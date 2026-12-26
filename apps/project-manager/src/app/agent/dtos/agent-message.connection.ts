import { ObjectType } from '@nest-boot/graphql';

import { agentMessageConnectionDefinition } from '../connections/agent-message.connection-definition.js';

@ObjectType({
  description:
    'A paginated connection of AI assistant conversation messages and pagination metadata.',
})
export class AgentMessageConnection
  extends agentMessageConnectionDefinition.Connection {}
