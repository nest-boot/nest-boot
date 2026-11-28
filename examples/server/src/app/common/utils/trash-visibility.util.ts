import { trashCutoff } from './trash-cutoff.util.js';

/**
 * Includes archived or recoverable records only when requested.
 * @param includeDeleted - Whether to expose records in the trash.
 * @param includeArchived - Whether to expose archived records.
 * @returns The visibility condition to combine with workspace and request filters.
 */
export function trashVisibility(
  includeDeleted: boolean,
  includeArchived: boolean,
) {
  const available = {
    deletedAt: null,
    ...(!includeArchived && { archivedAt: null }),
  };
  return includeDeleted
    ? { $or: [available, { deletedAt: { $gt: trashCutoff() } }] }
    : available;
}
