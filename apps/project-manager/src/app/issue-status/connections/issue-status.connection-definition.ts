import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { IssueStatus } from '../entities/issue-status.entity.js';

export const issueStatusConnectionDefinition = new ConnectionBuilder(
  IssueStatus,
)
  .addField({
    field: 'name',
    type: 'string',
    filterable: true,
    searchable: true,
    fulltext: 'searchableName',
    prefix: true,
  })
  .addField({
    field: 'position',
    type: 'string',
    sortable: true,
    filterable: false,
  })
  .build();
