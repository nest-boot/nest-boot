import { calendarDateSchema } from '@nest-boot/graphql';
import { GraphQLError } from 'graphql';

import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';

const ISSUE_STATUS_TYPES = new Set<string>(Object.values(IssueStatusType));
const INT32_FIELDS = ['number', 'priority', 'estimate'] as const;
const MIN_POSTGRES_INT4 = -2_147_483_648;
const MAX_POSTGRES_INT4 = 2_147_483_647;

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
 * Recursively traverses logical filter branches (`$and`, `$or`, `$not`) to validate leaf values.
 * @param node - Current filter branch or leaf record.
 */
function visit(node: unknown): void {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    return;
  }
  const record = node as Record<string, unknown>;
  assertOperands(record.dueDate, (value) => {
    if (!calendarDateSchema.safeParse(value).success) {
      throw new GraphQLError('Due date filters must use YYYY-MM-DD', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
  });
  const status = record.status;
  if (
    status &&
    typeof status === 'object' &&
    !Array.isArray(status) &&
    Object.hasOwn(status, 'type')
  ) {
    assertOperands((status as Record<string, unknown>).type, (value) => {
      if (typeof value !== 'string' || !ISSUE_STATUS_TYPES.has(value)) {
        throw new GraphQLError('Invalid issue status type filter', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
    });
  }
  for (const field of INT32_FIELDS) {
    if (Object.hasOwn(record, field)) {
      assertOperands(record[field], (value) => {
        if (
          typeof value !== 'number' ||
          !Number.isSafeInteger(value) ||
          value < MIN_POSTGRES_INT4 ||
          value > MAX_POSTGRES_INT4
        ) {
          throw new GraphQLError(`Integer filter out of range for ${field}`, {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
      });
    }
  }
  for (const branchKey of ['$and', '$or'] as const) {
    const branches = record[branchKey];
    if (Array.isArray(branches)) {
      for (const branch of branches) {
        visit(branch);
      }
    }
  }
  visit(record.$not);
}

/**
 * Validates calendar dates, status types, and PostgreSQL int4 bounds on issue filters.
 * @param filter - Parsed connection filter object.
 */
export function assertValidIssueFilterValues(filter: unknown): void {
  visit(filter);
}
