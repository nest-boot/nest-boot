import { extractQueryFieldValues } from './extract-query-field-values.util.js';

/**
 * Checks parsed filters and search clauses before querying a protected relation.
 * @param filter - Parsed connection filter.
 * @param query - Optional search expression.
 * @param relation - Entity relation property.
 * @param field - External filter field name.
 * @returns Whether the relation occurs in either argument.
 */
export function hasRelationFilter(
  filter: unknown,
  query: string | null | undefined,
  relation: string,
  field: string,
): boolean {
  const hasCondition = (node: unknown): boolean => {
    if (Array.isArray(node)) {
      return node.some((item) => hasCondition(item));
    }
    if (!node || typeof node !== 'object' || node instanceof Date) {
      return false;
    }

    const record = node as Record<string, unknown>;
    if (Object.hasOwn(record, relation) || Object.hasOwn(record, field)) {
      return true;
    }

    return Object.values(record).some((value) => hasCondition(value));
  };

  if (hasCondition(filter)) {
    return true;
  }
  if (!query) {
    return false;
  }

  return extractQueryFieldValues(query, new Set([field])).length > 0;
}
