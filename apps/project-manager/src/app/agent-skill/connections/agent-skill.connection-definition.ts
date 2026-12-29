import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { AgentSkill } from '../entities/agent-skill.entity.js';

export const agentSkillConnectionDefinition = new ConnectionBuilder(AgentSkill)
  .addField({
    field: 'name',
    type: 'string',
    sortable: true,
    filterable: true,
    searchable: true,
    prefix: true,
  })
  .addField({
    field: 'title',
    type: 'string',
    sortable: true,
    filterable: true,
    searchable: true,
    prefix: true,
  })
  .build();
