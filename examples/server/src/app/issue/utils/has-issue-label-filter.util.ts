import { extractQueryFieldValues } from '@/app/common/utils/extract-query-field-values.util.js';

const LABEL_FIELDS = new Set(['label_id']);

/**
 * Returns whether an issue filter object or search query expression targets `label_id` (`labelAssignments`).
 * @param filter - Parsed connection filter object.
 * @param query - Optional `search-syntax` query string.
 * @returns `true` if a label condition is present.
 */
export function hasIssueLabelFilter(
  filter: unknown,
  query?: string | null,
): boolean {
  const hasLabelCondition = (node: unknown): boolean => {
    if (Array.isArray(node)) {
      return node.some((item) => hasLabelCondition(item));
    }
    if (!node || typeof node !== 'object' || node instanceof Date) {
      return false;
    }

    const record = node as Record<string, unknown>;
    if (
      Object.hasOwn(record, 'labelAssignments') ||
      Object.hasOwn(record, 'label_id')
    ) {
      return true;
    }

    return Object.values(record).some((value) => hasLabelCondition(value));
  };

  if (hasLabelCondition(filter)) {
    return true;
  }
  if (!query) {
    return false;
  }

  return extractQueryFieldValues(query, LABEL_FIELDS).length > 0;
}
