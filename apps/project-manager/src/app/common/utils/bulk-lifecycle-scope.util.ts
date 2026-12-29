import type { BulkData } from '../schemas/bulk-data.schema.js';
import { hasRelationFilter } from './has-relation-filter.util.js';

/**
 * Select the archive and trash scopes for issue and project operations.
 * @param data - The original filter and search query.
 * @param action - The requested lifecycle operation.
 * @returns Visibility flags for the resource connection.
 */
export function bulkLifecycleScope(data: BulkData, action: string) {
  const { filter, query } = data;
  const restore = action.endsWith('Unarchive');
  const archived = hasRelationFilter(
    filter,
    query,
    'archivedAt',
    'archived_at',
  );
  return {
    includeArchived:
      restore ||
      (action.endsWith('Delete') &&
        (archived ||
          (typeof filter?.id === 'object' &&
            filter.id !== null &&
            '$in' in filter.id))),
    // Trashing an archived record keeps archivedAt. An archive selection
    // must not restore it unless the caller also targets the trash.
    includeTrashed:
      restore &&
      (!archived ||
        hasRelationFilter(filter, query, 'trashedAt', 'trashed_at')),
  };
}
