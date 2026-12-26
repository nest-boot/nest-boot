import { hasRelationFilter } from './has-relation-filter.util.js';

/**
 * Returns whether a filter object or search query expression targets `label_id` (`labels`).
 * @param filter - Parsed connection filter object.
 * @param query - Optional `search-syntax` query string.
 * @returns `true` if a label condition is present.
 */
export function hasLabelAssignmentFilter(
  filter: unknown,
  query?: string | null,
): boolean {
  return hasRelationFilter(filter, query, 'labels', 'label_id');
}
