import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { createLabelAssignmentFilter } from '@/app/common/utils/create-label-assignment-filter.util.js';

import { Issue } from '../entities/issue.entity.js';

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
    field: 'sub_issue_position',
    replacement: 'subIssuePosition',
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
    field: 'due_date',
    replacement: 'dueDate',
    type: 'date',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'started_at',
    replacement: 'startedAt',
    type: 'datetime',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'completed_at',
    replacement: 'completedAt',
    type: 'datetime',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'canceled_at',
    replacement: 'canceledAt',
    type: 'datetime',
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
    field: 'assignee_id',
    replacement: 'assignee.id',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'cycle_id',
    replacement: 'cycle.id',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'project_id',
    replacement: 'project.id',
    type: 'string',
    filterable: true,
  })
  .addField({
    field: 'parent_id',
    replacement: 'parent.id',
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
    field: 'created_by_id',
    replacement: 'createdBy.id',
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
    field: 'last_modified_at',
    replacement: 'lastModifiedAt',
    type: 'datetime',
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
