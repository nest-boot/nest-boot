/**
 * Resolves the mapped polymorphic `(owner_type, owner_id)` column names from MikroORM's schema callback mapping.
 *
 * MikroORM's `createSchemaColumnMappingObject()` exposes `columns.owner` as `fieldNames[0]` (`owner_type`),
 * while both `owner`'s ID column and the generated `ownerUser` / `ownerWorkspaceMember` / `ownerSystemAccount`
 * FK columns are produced by `namingStrategy.joinKeyColumnName(propertyName, pkField, false)`.
 * @param columns - Property-to-column mapping passed to MikroORM schema callbacks.
 * @returns Mapped `ownerType` and `ownerId` column names.
 */
export function resolveApiKeyOwnerColumns(columns: Record<string, string>): {
  ownerType: string;
  ownerId: string;
} {
  const ownerType = columns.owner || "owner_type";
  for (const [property, snakeSuffix, camelSuffix] of [
    ["ownerUser", "_user", "User"],
    ["ownerWorkspaceMember", "_workspace_member", "WorkspaceMember"],
    ["ownerSystemAccount", "_system_account", "SystemAccount"],
  ] as const) {
    const column = columns[property];
    if (!column) {
      continue;
    }
    for (const [token, replacement] of [
      [`owner${snakeSuffix}`, "owner"],
      [`owner${camelSuffix}`, "owner"],
      [`Owner${camelSuffix}`, "Owner"],
      [`OWNER${snakeSuffix.toUpperCase()}`, "OWNER"],
    ] as const) {
      const index = column.indexOf(token);
      if (index !== -1) {
        return {
          ownerType,
          ownerId:
            column.slice(0, index) +
            replacement +
            column.slice(index + token.length),
        };
      }
    }
  }
  return { ownerType, ownerId: "owner_id" };
}
