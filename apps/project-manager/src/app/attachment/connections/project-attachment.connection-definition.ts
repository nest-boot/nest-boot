import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { ProjectAttachment } from '../entities/project-attachment.entity.js';

export const projectAttachmentConnectionDefinition = new ConnectionBuilder(
  ProjectAttachment,
)
  .addField({
    field: 'created_at',
    replacement: 'createdAt',
    type: 'datetime',
    sortable: true,
    filterable: true,
  })
  .build();
