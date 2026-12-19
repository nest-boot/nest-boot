import { GraphQLError } from 'graphql';

import { uuidIdSchema } from '../schemas/uuid-id.schema.js';
import { extractQueryFieldValues } from './extract-query-field-values.util.js';

/**
 * Validates UUID operands for relation ID paths in a parsed connection filter
 * and optional field clauses in a `search-syntax` query string.
 * @param filter - Parsed connection filter object.
 * @param relationPaths - Dot-separated filter paths whose non-null operands must be UUIDs.
 * @param query - Optional `search-syntax` query string.
 * @param queryFields - Optional query field names (`field:uuid`) to validate in `query`.
 */
export function assertValidFilterUuids(
  filter: unknown,
  relationPaths: readonly string[],
  query?: string | null,
  queryFields?: readonly string[],
): void {
  const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date);

  const assertValidUuidOperand = (value: unknown, fieldPath: string): void => {
    if (value == null) {
      return;
    }
    if (typeof value !== 'string' || !uuidIdSchema.safeParse(value).success) {
      throw new GraphQLError(`Invalid UUID filter for ${fieldPath}`, {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
  };

  const assertValidUuidLeaf = (value: unknown, fieldPath: string): void => {
    if (value == null) {
      return;
    }
    if (!isPlainRecord(value)) {
      assertValidUuidOperand(value, fieldPath);
      return;
    }
    for (const operand of Object.values(value)) {
      if (Array.isArray(operand)) {
        for (const item of operand) {
          assertValidUuidOperand(item, fieldPath);
        }
      } else {
        assertValidUuidOperand(operand, fieldPath);
      }
    }
  };

  const inspectFilterPath = (
    node: Record<string, unknown>,
    segments: readonly string[],
    fieldPath: string,
  ): void => {
    let current: unknown = node;
    for (let index = 0; index < segments.length; index++) {
      if (!isPlainRecord(current)) {
        return;
      }
      const key = segments[index];
      if (!Object.hasOwn(current, key)) {
        return;
      }
      current = current[key];
      if (index === segments.length - 1) {
        assertValidUuidLeaf(current, fieldPath);
      }
    }
  };

  if (query && queryFields?.length) {
    const clauses = extractQueryFieldValues(query, new Set(queryFields));
    for (const { field, value, quoted } of clauses) {
      if (
        (quoted || value !== 'null') &&
        !uuidIdSchema.safeParse(value).success
      ) {
        throw new GraphQLError(`Invalid UUID filter for ${field}`, {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
    }
  }

  const walkFilter = (node: unknown): void => {
    if (!isPlainRecord(node) || relationPaths.length === 0) {
      return;
    }
    for (const fieldPath of relationPaths) {
      inspectFilterPath(node, fieldPath.split('.'), fieldPath);
    }
    for (const branchKey of ['$and', '$or'] as const) {
      const branches = node[branchKey];
      if (Array.isArray(branches)) {
        for (const branch of branches) {
          walkFilter(branch);
        }
      }
    }
    if (isPlainRecord(node.$not)) {
      walkFilter(node.$not);
    }
  };

  walkFilter(filter);
}
