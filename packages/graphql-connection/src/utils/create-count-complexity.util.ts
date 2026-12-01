import type { ComplexityEstimator } from "@nest-boot/graphql";

import type { ConnectionMetadata } from "../interfaces/index.js";
import { estimateConnectionFilterComplexity } from "./estimate-connection-filter-complexity.util.js";
import { filterComplexity } from "./filter-complexity.util.js";

/**
 * Creates a field complexity estimator for a standalone count.
 * @template Entity - The entity type being counted.
 * @param metadata - Filterable fields and the connection's filter schema.
 * @returns An estimator that prices the count and its filters.
 */
export function createCountComplexity<Entity extends object>(
  metadata?: Pick<
    ConnectionMetadata<Entity>,
    "fieldOptionsMap" | "filterQuerySchema"
  >,
): ComplexityEstimator {
  return ({ args }) =>
    10 +
    (metadata
      ? estimateConnectionFilterComplexity(args, metadata)
      : filterComplexity(args.filter));
}
