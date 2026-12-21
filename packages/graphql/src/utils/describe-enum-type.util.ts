import { assertName } from "graphql";

import { ENUM_TYPE_METADATA } from "../graphql.constants.js";
import type { GraphQLStaticEnumOptions } from "../interfaces/graphql-static-enum-options.interface.js";
import { getEnumMemberKeys } from "../schema-builder/utils/get-enum-member-keys.util.js";
import { assertEnumDescription } from "./assert-enum-description.util.js";

/**
 * Attaches documentation to a static enum without registering it in any schema.
 * Pass the enum itself to GraphQLModule.forFeature in the owning module.
 * @template T - Runtime enum object.
 * @param type - Enum returned by field and argument type functions.
 * @param options - GraphQL name, description and documentation for each member.
 * @throws {Error} For invalid metadata or a second declaration on the same object.
 */
export function describeEnumType<T extends Record<string, string | number>>(
  type: T,
  options: GraphQLStaticEnumOptions<T>,
): void {
  if (Reflect.hasOwnMetadata(ENUM_TYPE_METADATA, type)) {
    throw new Error(`GraphQL enum ${options.name} has already been described.`);
  }
  assertName(options.name);
  assertEnumDescription(options.name, options.description);
  for (const key of getEnumMemberKeys(type)) {
    assertEnumDescription(
      `${options.name}.${key}`,
      options.valuesMap?.[key]?.description,
    );
  }
  Reflect.defineMetadata(ENUM_TYPE_METADATA, options, type);
}
