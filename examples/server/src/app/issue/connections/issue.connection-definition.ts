import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { Issue } from '../entities/issue.entity.js';

export const issueConnectionDefinition = new ConnectionBuilder(Issue)
  .addField({
    field: 'number',
    type: 'number',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'position',
    type: 'string',
    sortable: true,
    filterable: false,
  })
  .addField({ field: 'archivedAt', type: 'date', filterable: true })
  .addField({ field: 'deletedAt', type: 'date', filterable: true })
  .build();
