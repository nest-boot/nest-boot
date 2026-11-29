import { ArgsType } from '@nest-boot/graphql';

import { agentMessageConnectionDefinition } from '../connections/agent-message.connection-definition.js';

@ArgsType()
export class AgentMessageConnectionArgs
  extends agentMessageConnectionDefinition.ConnectionArgs {}
