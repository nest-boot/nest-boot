import type { FilterQuery } from '@mikro-orm/core';
import type { z } from 'zod';

import { issueConnectionDefinition } from '@/app/issue/connections/issue.connection-definition.js';
import type { Issue } from '@/app/issue/entities/issue.entity.js';

import type { issueQueryToolFilterSchema } from '../schemas/issue-query-tool-filter.schema.js';

type IssueQueryToolFilterInput = Omit<
  z.output<typeof issueQueryToolFilterSchema>,
  'query' | 'includeArchived' | 'includeTrashed'
>;

const TOOL_FILTER_FIELD_MAP = [
  ['number', 'number'],
  ['statusId', 'status_id'],
  ['statusType', 'status_type'],
  ['assigneeId', 'assignee_id'],
  ['parentId', 'parent_id'],
  ['labelId', 'label_id'],
  ['createdById', 'created_by_id'],
  ['priority', 'priority'],
  ['estimate', 'estimate'],
] as const;

/**
 * Converts flat Mastra issue query arguments into a validated `IssueFilter` query object.
 * @param input - Structured issue filter arguments from agent tools.
 * @param options - Options controlling filter construction.
 * @param options.includeProject - Controls whether `projectId` is included in the generated filter.
 * @returns A MikroORM filter for `Issue`, or `undefined` when no filter fields are specified.
 */
export function buildIssueToolFilter(
  input: IssueQueryToolFilterInput,
  options: { includeProject?: boolean } = {},
): FilterQuery<Issue> | undefined {
  const { includeProject = true } = options;
  const rawFilter: Record<string, unknown> = {};

  for (const [inputKey, filterField] of TOOL_FILTER_FIELD_MAP) {
    const value = input[inputKey];
    if (value !== undefined) {
      rawFilter[filterField] = { $eq: value };
    }
  }

  if (includeProject && input.projectId !== undefined) {
    rawFilter.project_id = { $eq: input.projectId };
  }

  if (Object.keys(rawFilter).length === 0) {
    return undefined;
  }

  return issueConnectionDefinition.filterQuerySchema.parse(rawFilter);
}
