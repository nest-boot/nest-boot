import type { Abstract } from "@nestjs/common";
import { GraphQLNamedType } from "graphql";

import { targetsByType } from "../type-targets.js";

/**
 * Returns the class that a type of a code-first schema was generated from.
 * @param type GraphQL type of the value.
 * @returns Class reference behind the declared type.
 */
export function getTypeTarget(
  type: GraphQLNamedType | undefined,
): Abstract<object> | undefined {
  return type && targetsByType.get(type);
}
