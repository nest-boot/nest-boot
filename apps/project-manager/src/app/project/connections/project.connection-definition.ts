import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { createLabelAssignmentFilter } from '@/app/common/utils/create-label-assignment-filter.util.js';

import { Project } from '../entities/project.entity.js';

export const projectConnectionDefinition = new ConnectionBuilder(Project)
  .addField({
    field: 'name',
    type: 'string',
    sortable: true,
    filterable: true,
    searchable: true,
    fulltext: 'searchableText',
  })
  .addField({
    field: 'priority',
    type: 'number',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'status_id',
    replacement: 'status.id',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'status_type',
    replacement: 'status.type',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'leader_id',
    replacement: 'leader.id',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'label_group_id',
    replacement: createLabelAssignmentFilter,
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'label_id',
    replacement: createLabelAssignmentFilter,
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'created_at',
    replacement: 'createdAt',
    type: 'datetime',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'updated_at',
    replacement: 'updatedAt',
    type: 'datetime',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'archived_at',
    replacement: 'archivedAt',
    type: 'datetime',
    filterable: true,
  })
  .addField({
    field: 'trashed_at',
    replacement: 'trashedAt',
    type: 'datetime',
    filterable: true,
  })
  .build();
