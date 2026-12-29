import { type Count, CountPrecision } from '@nest-boot/graphql-connection';

/**
 * Estimates progress until the cursor is exhausted. For an unbounded result
 * keep one count window ahead so crossing the limit never signals completion.
 * @param processed - Attempts so far.
 * @param total - Initial bounded count.
 * @returns Integer percentage for an unfinished traversal.
 */
export function estimateBulkProgress(processed: number, total: Count): number {
  const estimate =
    total.precision === CountPrecision.AT_LEAST
      ? processed + total.count
      : total.count;
  return Math.min(99, Math.floor((100 * processed) / Math.max(1, estimate)));
}
