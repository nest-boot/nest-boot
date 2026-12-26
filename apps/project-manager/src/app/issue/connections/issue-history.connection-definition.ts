import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { IssueHistory } from '../entities/issue-history.entity.js';

export const issueHistoryConnectionDefinition = new ConnectionBuilder(
  IssueHistory,
)
  .addField({
    field: 'created_at',
    replacement: 'createdAt',
    type: 'datetime',
    sortable: true,
    filterable: true,
  })
  .build();
