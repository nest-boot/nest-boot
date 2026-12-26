import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { ProjectHistory } from '../entities/project-history.entity.js';

export const projectHistoryConnectionDefinition = new ConnectionBuilder(
  ProjectHistory,
)
  .addField({
    field: 'created_at',
    replacement: 'createdAt',
    type: 'datetime',
    sortable: true,
    filterable: true,
  })
  .build();
