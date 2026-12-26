import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { IssueAttachment } from '../entities/issue-attachment.entity.js';

export const issueAttachmentConnectionDefinition = new ConnectionBuilder(
  IssueAttachment,
)
  .addField({
    field: 'created_at',
    replacement: 'createdAt',
    type: 'datetime',
    sortable: true,
    filterable: true,
  })
  .build();
