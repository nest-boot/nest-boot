import type { GraphQLField } from "graphql/index.js";

/**
 * Reads the configured cost of executing a root mutation.
 * @param field - The root mutation field definition.
 * @returns The configured base cost or the default of ten points.
 */
export function mutationBaseCost(
  field: GraphQLField<unknown, unknown>,
): number {
  const { mutationComplexity } = field.extensions;
  return typeof mutationComplexity === "number" ? mutationComplexity : 10;
}
