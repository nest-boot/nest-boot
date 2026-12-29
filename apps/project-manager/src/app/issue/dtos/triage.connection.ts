import { ObjectType } from '@nest-boot/graphql';
import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { Issue } from '../entities/issue.entity.js';
import { IssueTriageView } from '../enums/issue-triage-view.enum.js';
import { triageVisibility } from '../utils/triage-visibility.util.js';

// Separate saved views from the issue list. The inbox maps snoozed to the
// triage argument so the server re-evaluates expired snoozes on every read.
const triage = new ConnectionBuilder(Issue, { abstractEdge: true })
  .addField({
    field: 'snoozed',
    type: 'boolean',
    filterable: true,
    replacement: ({ operator, value }) =>
      triageVisibility(
        (operator === '$ne' ? !value : value)
          ? IssueTriageView.SNOOZED
          : IssueTriageView.READY,
      ),
  })
  .addField({
    field: 'number',
    type: 'number',
    sortable: true,
    filterable: false,
  })
  .addField({
    field: 'priority',
    type: 'number',
    sortable: true,
    filterable: true,
  })
  .addField({
    field: 'created_at',
    replacement: 'createdAt',
    type: 'datetime',
    sortable: true,
    filterable: false,
  })
  .addField({
    field: 'title',
    type: 'string',
    searchable: true,
    fulltext: 'searchableText',
    filterable: false,
  })
  .build();

@ObjectType({ description: 'Workspace triage queue for saved inbox views.' })
export class TriageConnection extends triage.Connection {}
