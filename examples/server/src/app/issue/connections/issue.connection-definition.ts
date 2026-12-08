import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { Issue } from '../entities/issue.entity.js';
import { createIssueLabelFilter } from '../utils/create-issue-label-filter.util.js';

export const issueConnectionDefinition = new ConnectionBuilder(Issue)
  .addField({
    field: 'number',
    type: 'number',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'position',
    type: 'string',
    sortable: true,
    filterable: false,
  })
  .addField({
    field: 'title',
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
    field: 'estimate',
    type: 'number',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'dueAt',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'startedAt',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'completedAt',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'canceledAt',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'stateId',
    replacement: 'state.id',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'stateType',
    replacement: 'state.type',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'assigneeId',
    replacement: 'assignee.id',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'projectId',
    replacement: 'project.id',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'parentId',
    replacement: 'parent.id',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'labelId',
    replacement: createIssueLabelFilter,
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'createdById',
    replacement: 'createdBy.id',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'createdAt',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'updatedAt',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'lastModifiedAt',
    type: 'date',
    filterable: true,
  })
  .addField({ field: 'archivedAt', type: 'date', filterable: true })
  .addField({ field: 'trashedAt', type: 'date', filterable: true })
  .build();
