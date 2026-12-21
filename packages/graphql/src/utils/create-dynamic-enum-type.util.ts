import { assertName } from "graphql";

import { DYNAMIC_ENUM_TYPE_METADATA } from "../graphql.constants.js";
import type { DynamicEnumType } from "../interfaces/dynamic-enum-type.interface.js";
import type { GraphQLEnumTypeOptions } from "../interfaces/graphql-enum-type-options.interface.js";
import { assertEnumDescription } from "./assert-enum-description.util.js";

/**
 * Creates an enum reference whose members are supplied by the application's features.
 * @param options - GraphQL name, description and optional directives.
 * @returns A fresh reference for fields, arguments and GraphQLModule.forFeature.
 * @throws {Error} If the name is invalid or the description is empty.
 */
export function createDynamicEnumType(
  options: GraphQLEnumTypeOptions,
): DynamicEnumType {
  const { name, description, directives } = options;
  assertName(name);
  assertEnumDescription(name, description);
  return Object.freeze({
    [DYNAMIC_ENUM_TYPE_METADATA]: Object.freeze({
      name,
      description,
      directives: directives?.slice(),
    }),
  });
}
