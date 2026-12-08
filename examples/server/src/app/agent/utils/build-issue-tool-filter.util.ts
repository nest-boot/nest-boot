import type { FilterQuery } from '@mikro-orm/core';
import type { z } from 'zod';

import { issueConnectionDefinition } from '@/app/issue/connections/issue.connection-definition.js';
import type { Issue } from '@/app/issue/entities/issue.entity.js';

import type { issueQueryToolFilterSchema } from '../schemas/issue-query-tool-filter.schema.js';

type IssueQueryToolFilterInput = Omit<
  z.output<typeof issueQueryToolFilterSchema>,
  'query' | 'includeArchived' | 'includeTrashed'
>;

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

  for (const field of [
    'number',
    'stateId',
    'stateType',
    'assigneeId',
    'parentId',
    'labelId',
    'createdById',
    'priority',
    'estimate',
  ] as const) {
    const value = input[field];
    if (value !== undefined) {
      rawFilter[field] = { $eq: value };
    }
  }

  if (includeProject && input.projectId !== undefined) {
    rawFilter.projectId = { $eq: input.projectId };
  }

  if (Object.keys(rawFilter).length === 0) {
    return undefined;
  }

  return issueConnectionDefinition.filterQuerySchema.parse(rawFilter);
}
