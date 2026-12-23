import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { ProjectComment } from '../entities/project-comment.entity.js';

export const projectCommentConnectionDefinition = new ConnectionBuilder(
  ProjectComment,
)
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
    type: 'datetime',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'updated_at',
    replacement: 'updatedAt',
    type: 'datetime',
    sortable: true,
    filterable: true,
  })
  .build();
