import type { FilterQuery } from "@mikro-orm/core";

import type {
  ConnectionMetadata,
  CountArgsInterface,
} from "../interfaces/index.js";
import { filterComplexity } from "./filter-complexity.util.js";
import { parseConnectionQuery } from "./parse-connection-query.util.js";

/**
 * Estimates the cost of applying the two client filters to one database query.
 * @param args - The caller's search expression and GraphQL-coerced filter.
 * @param metadata - Filterable fields and the connection's filter schema.
 * @returns The cost of applying the filters once.
 */
export function estimateConnectionFilterComplexity<Entity extends object>(
  args: CountArgsInterface<Entity>,
  metadata: Pick<
    ConnectionMetadata<Entity>,
    "fieldOptionsMap" | "filterQuerySchema"
  >,
): number {
  const explicitCost = filterComplexity(args.filter);
  let searchFilter: FilterQuery<Entity> | null;
  try {
    searchFilter = parseConnectionQuery(args.query, metadata);
  } catch {
    // The resolver still validates search expressions and reports its usual error.
    return explicitCost;
  }

  const searchCost = filterComplexity(searchFilter);
  const combineCost = explicitCost > 0 && searchCost > 0 ? 1 : 0;
  return explicitCost + searchCost + combineCost;
}
