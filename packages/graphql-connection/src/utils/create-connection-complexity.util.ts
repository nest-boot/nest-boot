import type { ActualCostEstimator, CostEstimator } from "@nest-boot/graphql";

import type {
  ConnectionMetadata,
  ConnectionResult,
} from "../interfaces/index.js";
import { estimateConnectionFilterComplexity } from "./estimate-connection-filter-complexity.util.js";
import { resolveConnectionPagination } from "./resolve-connection-pagination.util.js";

/**
 * Creates a GraphQL field complexity estimator using a connection's filters.
 * @template Entity - The entity type being queried.
 * @param metadata - Filterable fields and the connection's filter schema.
 * @returns An estimator that prices the page and its filters.
 */
export function createConnectionComplexity<Entity extends object>(
  metadata: Pick<
    ConnectionMetadata<Entity>,
    "fieldOptionsMap" | "filterQuerySchema"
  >,
): {
  estimate: CostEstimator;
  actual: ActualCostEstimator<ConnectionResult<Entity>>;
} {
  const baseCost = (args: Record<string, unknown>) =>
    2 + estimateConnectionFilterComplexity(args, metadata);
  return {
    estimate: ({ args, childComplexity }) => {
      const pagination = resolveConnectionPagination(args);
      if ("error" in pagination) {
        return 0;
      }
      return baseCost(args) + pagination.limit + childComplexity;
    },
    actual: ({ args, result, childComplexity }) =>
      baseCost(args) + (result?.edges.length ?? 0) + childComplexity,
  };
}
