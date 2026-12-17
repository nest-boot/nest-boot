import { getNamedType, type GraphQLOutputType, isEnumType } from "graphql";

/**
 * Omits retired grants from GraphQL responses without changing effective grants.
 * @param permissions - Stored permissions on the identity or credential.
 * @param returnType - Permission field in the executing schema.
 * @returns Stored grants that this application's enum can serialize.
 * @throws {TypeError} If the permission field is not backed by an enum.
 */
export function filterPermissionValues(
  permissions: readonly string[],
  returnType: GraphQLOutputType,
): string[] {
  const type = getNamedType(returnType);
  if (!isEnumType(type)) {
    throw new TypeError("Expected a permission enum");
  }
  const allowed = new Set(type.getValues().map(({ value }) => value));
  return permissions.filter((permission) => allowed.has(permission));
}
