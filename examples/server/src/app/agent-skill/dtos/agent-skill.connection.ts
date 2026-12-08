import { ObjectType } from '@nest-boot/graphql';

import { agentSkillConnectionDefinition } from '../connections/agent-skill.connection-definition.js';

@ObjectType({
  description:
    'A paginated connection of AI assistant skills and pagination metadata.',
})
export class AgentSkillConnection
  extends agentSkillConnectionDefinition.Connection {}
