import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { File } from '../entities/file.entity.js';

export const fileConnectionDefinition = new ConnectionBuilder(File)
  .addField({
    field: 'filename',
    type: 'string',
    sortable: true,
    filterable: true,
  })
  .addField({ field: 'mimeType', type: 'string', filterable: true })
  .addField({
    field: 'createdAt',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .build();
