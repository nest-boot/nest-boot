import { ArgsType } from '@nest-boot/graphql';

import { agentSkillConnectionDefinition } from '../connections/agent-skill.connection-definition.js';

@ArgsType()
export class AgentSkillBulkArgs
  extends agentSkillConnectionDefinition.BulkArgs {}
