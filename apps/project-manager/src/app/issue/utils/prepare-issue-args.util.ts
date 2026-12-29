import { authorize } from '@nest-boot/auth';

import { assertValidFilterUuids } from '@/app/common/utils/assert-valid-filter-uuids.util.js';
import { hasLabelAssignmentFilter } from '@/app/common/utils/has-label-assignment-filter.util.js';
import { hasRelationFilter } from '@/app/common/utils/has-relation-filter.util.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';

import type { IssueCountArgs } from '../dtos/issue-count.args.js';
import { Cycle } from '../entities/cycle.entity.js';
import { assertValidIssueFilterValues } from './assert-valid-issue-filter-values.util.js';
import { assertValidIssueQueryClauses } from './assert-valid-issue-query-clauses.util.js';
import { normalizeIssueSearchQuery } from './normalize-issue-search-query.util.js';

const ISSUE_RELATION_UUID_PATHS = [
  'status.id',
  'assignee.id',
  'project.id',
  'cycle.id',
  'parent.id',
  'createdBy.id',
] as const;

const ISSUE_QUERY_UUID_FIELDS = [
  'status_id',
  'assignee_id',
  'project_id',
  'cycle_id',
  'parent_id',
  'created_by_id',
  'label_id',
  'label_group_id',
] as const;

/**
 * Normalizes the issue search query, checks label and cycle permissions on relation filters,
 * and validates UUIDs, enum categories, and int32 bounds across filter and query arguments.
 * @param args - Issue connection or count arguments.
 * @returns Shallow copy of `args` with the normalized `query`.
 */
export function prepareIssueArgs<
  T extends Pick<IssueCountArgs, 'query' | 'filter'>,
>(args: T): T {
  const query = normalizeIssueSearchQuery(args.query);
  if (hasLabelAssignmentFilter(args.filter, query)) {
    authorize('read', IssueLabel);
  }
  if (hasRelationFilter(args.filter, query, 'cycle', 'cycle_id')) {
    authorize('read', Cycle);
  }
  assertValidFilterUuids(
    args.filter,
    ISSUE_RELATION_UUID_PATHS,
    query,
    ISSUE_QUERY_UUID_FIELDS,
  );
  assertValidIssueFilterValues(args.filter);
  if (query) {
    assertValidIssueQueryClauses(query);
  }
  return { ...args, query };
}
