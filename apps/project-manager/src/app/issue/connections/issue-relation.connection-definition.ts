import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { IssueRelation } from '../entities/issue-relation.entity.js';

export const issueRelationConnectionDefinition = new ConnectionBuilder(
  IssueRelation,
)
  .addField({ field: 'type', type: 'string', filterable: true })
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
