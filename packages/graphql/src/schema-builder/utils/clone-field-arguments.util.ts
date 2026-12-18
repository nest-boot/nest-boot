import { GraphQLFieldConfigArgumentMap } from "graphql";

import { cloneValue } from "./clone-value.util.js";

/**
 * Give each resolver its own arguments while preserving object-valued enum identities.
 * @param args Arguments supplied to the resolver.
 * @param definitions Schema definitions for the arguments.
 * @returns Independent argument values for this resolver.
 */
export function cloneFieldArguments(
  args: Record<string, unknown>,
  definitions: GraphQLFieldConfigArgumentMap,
) {
  const result = { ...args };
  const copies = new Map<unknown, unknown>();
  for (const name of Object.keys(args)) {
    const type = definitions[name]?.type;
    result[name] = cloneValue(args[name], type, copies);
  }
  return result;
}
