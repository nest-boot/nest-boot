import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { IssueRelation } from '../entities/issue-relation.entity.js';

export const issueRelationConnectionDefinition = new ConnectionBuilder(
  IssueRelation,
)
  .addField({ field: 'type', type: 'string', filterable: true })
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
