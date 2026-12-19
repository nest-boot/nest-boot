import { GraphQLError } from 'graphql';
import { z } from 'zod';

import { extractQueryFieldValues } from '@/app/common/utils/extract-query-field-values.util.js';

import type { ProjectCountArgs } from '../dtos/project-count.args.js';

const PRIORITY_FIELDS = new Set(['priority']);
const int32 = z.int32();

/**
 * Rejects values outside PostgreSQL's integer type.
 * @param value - Priority filter operand.
 */
function assertIntegerPriority(value: unknown): void {
  if (!int32.safeParse(value).success) {
    throw new GraphQLError('Integer filter out of range for priority', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

/**
 * Walks logical and comparison branches of a parsed filter.
 * @param node - Filter branch or operand.
 */
function inspectFilter(node: unknown): void {
  if (typeof node === 'number') {
    assertIntegerPriority(node);
  } else if (Array.isArray(node)) {
    node.forEach(inspectFilter);
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (PRIORITY_FIELDS.has(key) || key.startsWith('$')) {
        inspectFilter(value);
      }
    }
  }
}

/**
 * Validates numeric operands for the PostgreSQL integer priority column.
 * @param args - Structured filter and search expression from the connection.
 */
export function assertValidProjectPriorityFilters(
  args: Pick<ProjectCountArgs, 'filter' | 'query'>,
): void {
  const { filter, query } = args;
  inspectFilter(filter);
  if (query) {
    for (const { value, quoted } of extractQueryFieldValues(
      query,
      PRIORITY_FIELDS,
    )) {
      if (quoted || value !== 'null') {
        assertIntegerPriority(value.trim() === '' ? Number.NaN : Number(value));
      }
    }
  }
}
