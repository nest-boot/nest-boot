import { isPlainObject } from "lodash-es";

const logicalOperators = new Set(["$and", "$or", "$not"]);

/**
 * Counts comparisons, logical groups, and the terms in comparison lists.
 * @param filter - A normalized connection filter or a term in it.
 * @returns The structural complexity of the filter.
 */
export function filterComplexity(filter: unknown): number {
  if (filter == null) {
    return 0;
  }
  if (Array.isArray(filter)) {
    return (filter as unknown[]).reduce<number>(
      (cost, term) => cost + filterComplexity(term),
      0,
    );
  }
  if (!isPlainObject(filter)) {
    return 1;
  }

  let cost = 0;
  for (const [key, value] of Object.entries(filter)) {
    if (logicalOperators.has(key)) {
      cost += 1 + filterComplexity(value);
    } else if (key.startsWith("$")) {
      cost += Array.isArray(value) ? Math.max(1, value.length) : 1;
    } else {
      cost += Math.max(1, filterComplexity(value));
    }
  }
  return cost;
}
