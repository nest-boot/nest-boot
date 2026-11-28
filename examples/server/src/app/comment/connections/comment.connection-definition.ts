import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { Comment } from '../entities/comment.entity.js';

export const commentConnectionDefinition = new ConnectionBuilder(Comment)
  .addField({
    field: 'createdAt',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .build();
