import { trashCutoff } from './trash-cutoff.util.js';

/**
 * Includes archived or recoverable records only when requested.
 * @param includeTrashed - Whether to expose records in the trash.
 * @param includeArchived - Whether to expose archived records.
 * @returns The visibility condition to combine with workspace and request filters.
 */
export function trashVisibility(
  includeTrashed: boolean,
  includeArchived: boolean,
) {
  const available = {
    trashedAt: null,
    ...(!includeArchived && { archivedAt: null }),
  };
  return includeTrashed
    ? { $or: [available, { trashedAt: { $gt: trashCutoff() } }] }
    : available;
}
