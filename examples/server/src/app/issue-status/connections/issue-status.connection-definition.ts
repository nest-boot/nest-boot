import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { IssueStatus } from '../entities/issue-status.entity.js';

export const issueStatusConnectionDefinition = new ConnectionBuilder(
  IssueStatus,
)
  .addField({
    field: 'position',
    type: 'string',
    sortable: true,
    filterable: false,
  })
  .build();
