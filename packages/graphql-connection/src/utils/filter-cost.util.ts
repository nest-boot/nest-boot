import { isPlainObject } from "lodash-es";

const logicalOperators = new Set<PropertyKey>(["$and", "$or", "$not"]);

/**
 * Counts comparisons, logical groups, and the terms in comparison lists.
 * @param filter - A normalized connection filter or a term in it.
 * @returns The structural cost of the filter.
 */
export function filterCost(filter: unknown): number {
  if (filter == null) {
    return 0;
  }
  if (Array.isArray(filter)) {
    return (filter as unknown[]).reduce<number>(
      (cost, term) => cost + filterCost(term),
      0,
    );
  }
  if (!isPlainObject(filter)) {
    return 1;
  }

  let cost = 0;
  for (const key of Reflect.ownKeys(filter)) {
    const value: unknown = Reflect.get(filter, key);
    if (logicalOperators.has(key)) {
      cost += 1 + filterCost(value);
    } else if (typeof key === "string" && key.startsWith("$")) {
      cost += Array.isArray(value) ? Math.max(1, value.length) : 1;
    } else {
      cost += Math.max(1, filterCost(value));
    }
  }
  return cost;
}
