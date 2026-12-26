import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { Cycle } from '../entities/cycle.entity.js';

export const cycleConnectionDefinition = new ConnectionBuilder(Cycle)
  .addField({
    field: 'number',
    type: 'number',
    sortable: true,
    filterable: false,
  })
  .build();
