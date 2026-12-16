import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { ProjectLabel } from '../entities/project-label.entity.js';

export const projectLabelConnectionDefinition = new ConnectionBuilder(
  ProjectLabel,
)
  .addField({ field: 'name', type: 'string', sortable: true, filterable: true })
  .build();
