import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { ProjectStatus } from '../entities/project-status.entity.js';

export const projectStatusConnectionDefinition = new ConnectionBuilder(
  ProjectStatus,
)
  .addField({
    field: 'position',
    type: 'string',
    sortable: true,
    filterable: false,
  })
  .build();
