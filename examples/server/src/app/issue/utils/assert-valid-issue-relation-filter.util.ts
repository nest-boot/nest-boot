import { GraphQLBadUserInputError } from '@nest-boot/graphql';

import { IssueRelationType } from '../enums/issue-relation-type.enum.js';

const ISSUE_RELATION_TYPES = new Set<string>(Object.values(IssueRelationType));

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
 * Recursively validates `type` enum operands on an `IssueRelationFilter` object.
 * @param filter - Parsed connection filter object.
 */
export function assertValidIssueRelationFilter(filter: unknown): void {
  if (!filter || typeof filter !== 'object' || Array.isArray(filter)) {
    return;
  }
  const record = filter as Record<string, unknown>;
  if (Object.hasOwn(record, 'type')) {
    assertOperands(record.type, (value) => {
      if (typeof value !== 'string' || !ISSUE_RELATION_TYPES.has(value)) {
        throw new GraphQLBadUserInputError(
          'Invalid issue relation type filter',
        );
      }
    });
  }
  for (const branchKey of ['$and', '$or'] as const) {
    const branches = record[branchKey];
    if (Array.isArray(branches)) {
      for (const branch of branches) {
        assertValidIssueRelationFilter(branch);
      }
    }
  }
  assertValidIssueRelationFilter(record.$not);
}
