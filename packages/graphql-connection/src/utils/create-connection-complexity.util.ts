import type {
  ComplexityEstimator,
  FieldComplexityEstimatorArgs,
} from "@nest-boot/graphql";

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
): ComplexityEstimator {
  return ({
    args,
    childComplexity,
    resolved,
  }: FieldComplexityEstimatorArgs<ConnectionResult<Entity>>) => {
    const pagination = resolveConnectionPagination(args);
    if ("error" in pagination) {
      return 0;
    }

    const baseCost = 2 + estimateConnectionFilterComplexity(args, metadata);
    if (resolved) {
      const { result } = resolved;
      return (
        baseCost + (Array.isArray(result?.edges) ? result.edges.length : 0)
      );
    }

    return baseCost + pagination.limit * (1 + Math.max(0, childComplexity));
  };
}
