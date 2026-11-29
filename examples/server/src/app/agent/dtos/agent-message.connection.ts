import { ObjectType } from '@nest-boot/graphql';

import { agentMessageConnectionDefinition } from '../connections/agent-message.connection-definition.js';

@ObjectType()
export class AgentMessageConnection
  extends agentMessageConnectionDefinition.Connection {}
