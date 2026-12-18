import type { Abstract } from "@nestjs/common";
import { GraphQLNamedType } from "graphql";

import { targetsByType } from "../type-targets.js";

/**
 * Records the class that a type of a code-first schema was generated from.
 * A name does not identify a class: several classes (e.g., of different
 * endpoints) can declare a type of the same name.
 * @param type GraphQL type of the value.
 * @param target Class or prototype declaring the member.
 */
export function setTypeTarget(
  type: GraphQLNamedType,
  target: Abstract<object>,
) {
  targetsByType.set(type, target);
}
