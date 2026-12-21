import { assertName } from "graphql";

import type { DynamicEnumType } from "../dynamic-enum-type.js";
import { DYNAMIC_ENUM_TYPE_METADATA } from "../graphql.constants.js";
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
  const type = Object.freeze({}) as DynamicEnumType;
  Reflect.defineMetadata(
    DYNAMIC_ENUM_TYPE_METADATA,
    { name, description, directives: directives?.slice() },
    type,
  );
  return type;
}
