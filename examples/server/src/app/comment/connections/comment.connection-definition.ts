import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { Comment } from '../entities/comment.entity.js';

export const commentConnectionDefinition = new ConnectionBuilder(Comment)
  .addField({
    field: 'body',
    type: 'string',
    filterable: true,
    searchable: true,
    fulltext: 'searchableBody',
  })
  .addField({
    field: 'createdById',
    replacement: 'createdBy.id',
    type: 'string',
    filterable: true,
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
  .build();
