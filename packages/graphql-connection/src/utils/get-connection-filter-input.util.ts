import { CONNECTION_FILTER_INPUTS } from "../graphql-connection.constants.js";

/**
 * Reads the public input before scalar coercion expands aliases, relations and
 * relative dates. Use this value when passing a filter to another process.
 * @param filter - Filter argument received by the resolver.
 * @returns An independent copy of the public input, or nullish for an absent filter.
 * @throws {TypeError} If the value is not a coerced connection filter.
 */
export function getConnectionFilterInput(filter: unknown): unknown {
  if (filter == null) {
    return filter;
  }
  if (typeof filter !== "object" || !CONNECTION_FILTER_INPUTS.has(filter)) {
    throw new TypeError("Original connection filter input is unavailable");
  }
  // Only callers exporting a selection need a second copy of its public form.
  return structuredClone(CONNECTION_FILTER_INPUTS.get(filter));
}
