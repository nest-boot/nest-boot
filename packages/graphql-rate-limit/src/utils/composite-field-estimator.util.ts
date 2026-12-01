import { getNamedType, isCompositeType } from "graphql/index.js";
import type { ComplexityEstimatorArgs } from "graphql-query-complexity";

/**
 * Adds one point to the child cost of an object, interface, or union field.
 * @param args - Field metadata and its calculated child cost.
 * @returns The composite field cost, if applicable.
 */
export function compositeFieldEstimator(
  args: ComplexityEstimatorArgs,
): number | undefined {
  if (isCompositeType(getNamedType(args.field.type))) {
    return 1 + args.childComplexity;
  }
}
