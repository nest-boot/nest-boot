import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { IssueLabel } from '../entities/issue-label.entity.js';

export const issueLabelConnectionDefinition = new ConnectionBuilder(IssueLabel)
  .addField({ field: 'name', type: 'string', sortable: true, filterable: true })
  .addField({
    field: 'parent_id',
    replacement: 'parent.id',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'is_group',
    replacement: 'isGroup',
    type: 'boolean',
    filterable: true,
  })
  .build();
