import { BadRequestException } from '@nestjs/common';

/**
 * Computes the changes while the parent row is locked for editing.
 * @param labels - Existing label assignments.
 * @param toAdd - Requested label IDs to add.
 * @param toRemove - Requested label IDs to remove.
 * @returns Missing IDs to load and existing labels to remove.
 */
export function resolveLabelChanges<T extends { id: string }>(
  labels: T[],
  toAdd: string[],
  toRemove: string[],
) {
  const additions = new Set(toAdd.map((id) => id.toLowerCase()));
  const removals = new Set(toRemove.map((id) => id.toLowerCase()));
  if ([...additions].some((id) => removals.has(id))) {
    throw new BadRequestException(
      'A label cannot be added and removed in the same update',
    );
  }
  for (const label of labels) {
    additions.delete(label.id);
  }
  const remove = labels.filter((label) => removals.has(label.id));
  if (labels.length + additions.size - remove.length > 100) {
    throw new BadRequestException('At most 100 labels can be assigned');
  }
  return { add: [...additions], remove };
}
