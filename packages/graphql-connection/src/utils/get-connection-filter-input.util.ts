import { CONNECTION_FILTER_INPUTS } from "../graphql-connection.constants.js";

/**
 * Recovers the public filter input for validation as part of a larger predicate.
 * @param filter - The value returned by the connection's GraphQL filter scalar.
 * @returns The public input, including field names before replacement.
 */
export function getConnectionFilterInput(filter: unknown): unknown {
  return filter !== null &&
    typeof filter === "object" &&
    CONNECTION_FILTER_INPUTS.has(filter)
    ? CONNECTION_FILTER_INPUTS.get(filter)
    : filter;
}
