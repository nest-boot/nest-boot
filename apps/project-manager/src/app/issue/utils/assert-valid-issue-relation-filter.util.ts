import { GraphQLError } from 'graphql';

import { extractQueryFieldValues } from '@/app/common/utils/extract-query-field-values.util.js';

import { IssueRelationType } from '../enums/issue-relation-type.enum.js';

const ISSUE_RELATION_TYPES = new Set<string>(Object.values(IssueRelationType));
const RELATION_QUERY_FIELDS = new Set<string>(['type']);

/**
 * Validates scalar or operator-wrapped filter leaf operands.
 * @param leaf - Scalar value, array, or operator object to inspect.
 * @param validate - Callback validating each non-null scalar operand.
 */
function assertOperands(
  leaf: unknown,
  validate: (value: unknown) => void,
): void {
  if (leaf == null) {
    return;
  }
  if (typeof leaf !== 'object' || Array.isArray(leaf)) {
    validate(leaf);
    return;
  }
  for (const operand of Object.values(leaf as Record<string, unknown>)) {
    if (Array.isArray(operand)) {
      for (const item of operand) {
        if (item != null) {
          validate(item);
        }
      }
    } else if (operand != null) {
      validate(operand);
    }
  }
}

/**
 * Recursively validates `type` enum operands on an `IssueRelationFilter` node.
 * @param filter - Parsed connection filter branch or leaf object.
 */
function visitRelationFilter(filter: unknown): void {
  if (!filter || typeof filter !== 'object' || Array.isArray(filter)) {
    return;
  }
  const record = filter as Record<string, unknown>;
  if (Object.hasOwn(record, 'type')) {
    assertOperands(record.type, (value) => {
      if (typeof value !== 'string' || !ISSUE_RELATION_TYPES.has(value)) {
        throw new GraphQLError('Invalid issue relation type filter', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
    });
  }
  for (const branchKey of ['$and', '$or'] as const) {
    const branches = record[branchKey];
    if (Array.isArray(branches)) {
      for (const branch of branches) {
        visitRelationFilter(branch);
      }
    }
  }
  visitRelationFilter(record.$not);
}

/**
 * Validates `type` enum values across both `IssueRelationFilter` and `query` syntax.
 * @param filter - Parsed connection filter object.
 * @param query - Optional structured search query string.
 */
export function assertValidIssueRelationFilter(
  filter: unknown,
  query?: string | null,
): void {
  visitRelationFilter(filter);
  if (query) {
    for (const { value, quoted } of extractQueryFieldValues(
      query,
      RELATION_QUERY_FIELDS,
    )) {
      if ((quoted || value !== 'null') && !ISSUE_RELATION_TYPES.has(value)) {
        throw new GraphQLError('Invalid issue relation type filter', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
    }
  }
}
