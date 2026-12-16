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
    field: 'created_by_id',
    replacement: 'createdBy.id',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'created_at',
    replacement: 'createdAt',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'updated_at',
    replacement: 'updatedAt',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .build();
