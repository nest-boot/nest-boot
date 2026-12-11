import { CLASS_TYPE_METADATA } from "@nest-boot/graphql";

import { FILE_REFERENCE_GRAPHQL_SCOPE } from "../file.constants.js";

/**
 * Checks whether an owner explicitly declares a GraphQL object type with file references.
 * @param owner - The registered owner class.
 * @param scope - The expected owner scope.
 * @returns Whether the shared resolver should be registered.
 */
export function hasFileReferenceObjectType(
  owner: object,
  scope: "user" | "workspace",
): boolean {
  return (
    Reflect.getOwnMetadata(CLASS_TYPE_METADATA, owner) === "objectType" &&
    Reflect.getMetadata(FILE_REFERENCE_GRAPHQL_SCOPE, owner) === scope
  );
}
