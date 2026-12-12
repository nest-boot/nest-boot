import { coerceInputValue, type GraphQLInputType } from "graphql";

import { CONNECTION_FILTER_INPUTS } from "../graphql-connection.constants.js";

/**
 * Applies an additional public filter to a connection's current filter argument.
 * Coercing the combined input enforces the scalar's limits across both predicates.
 * @param type - The filter argument type from the executable schema.
 * @param input - Additional criteria in the connection's public input format.
 * @param filter - The optional filter argument already coerced by GraphQL.
 * @returns The coerced filter ready for the resolver.
 */
export function intersectConnectionFilters(
  type: GraphQLInputType,
  input: Record<string, unknown>,
  filter?: unknown,
): unknown {
  if (filter == null) {
    return coerceInputValue(input, type);
  }
  const original =
    typeof filter === "object"
      ? (CONNECTION_FILTER_INPUTS.get(filter) ?? filter)
      : filter;
  return coerceInputValue({ $and: [input, original] }, type);
}
