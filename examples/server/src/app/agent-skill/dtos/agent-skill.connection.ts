import { ObjectType } from '@nest-boot/graphql';

import { agentSkillConnectionDefinition } from '../connections/agent-skill.connection-definition.js';

@ObjectType()
export class AgentSkillConnection
  extends agentSkillConnectionDefinition.Connection {}
