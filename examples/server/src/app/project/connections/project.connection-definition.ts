import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { Project } from '../entities/project.entity.js';

export const projectConnectionDefinition = new ConnectionBuilder(Project)
  .addField({
    field: 'name',
    type: 'string',
    sortable: true,
    filterable: true,
    searchable: true,
    fulltext: 'searchableText',
  })
  .addField({
    field: 'createdAt',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'updatedAt',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .addField({ field: 'archivedAt', type: 'date', filterable: true })
  .addField({ field: 'trashedAt', type: 'date', filterable: true })
  .build();
