import type { EntityMetadata, Platform } from "@mikro-orm/core";

/**
 * Binds workspace access and usage checks to this connection's discovered SQL mappings.
 * @param file - File entity mapping.
 * @param reference - File reference entity mapping.
 * @param owners - Registered owner mappings.
 * @param platform - Database platform used to quote identifiers and values.
 */
export function configureWorkspaceFileMapping(
  file: EntityMetadata,
  reference: EntityMetadata,
  owners: readonly EntityMetadata[],
  platform: Platform,
): void {
  const defaultSchema =
    platform.getConfig().get("schema") ?? platform.getDefaultSchemaName();
  const table = (meta: EntityMetadata) => {
    const schema = meta.schema ?? defaultSchema;
    return platform.quoteIdentifier(
      schema ? `${schema}.${meta.tableName}` : meta.tableName,
    );
  };
  const column = (meta: EntityMetadata, property: string) =>
    platform.quoteIdentifier(meta.properties[property].fieldNames[0]);
  const ref = platform.quoteIdentifier(reference.tableName);
  const asset = platform.quoteIdentifier(file.tableName);
  const target = reference.tableName === "target" ? "file_owner" : "target";
  const workspace = column(reference, "workspace");
  const fileId = column(reference, "file");
  const ownerChecks = owners.map(
    (owner) =>
      `(${column(reference, "ownerType")} = ${platform.quoteValue(owner.tableName)} and exists (
      select 1 from ${table(owner)} as ${target}
      where ${target}.${column(owner, "id")} = ${ref}.${column(reference, "ownerId")}
        and ${target}.${column(owner, "workspace")} = ${ref}.${workspace}
    ))`,
  );
  reference.policies.push({
    name: "file_reference_target_scope",
    type: "restrictive",
    roles: ["authenticated"],
    using: "true",
    check: `exists (
      select 1 from ${table(file)}
      where ${asset}.${column(file, "id")} = ${ref}.${fileId} and ${asset}.${column(file, "status")} = 'ready'
        and ${asset}.${column(file, "workspace")} = ${ref}.${workspace}
      for share of ${asset}
    ) and (${ownerChecks.join(" or ") || "false"})`,
  });
  file.properties.isUsed.formula = (_columns, source) => `exists (
    select 1 from ${table(reference)} as usage
    where usage.${fileId} = ${source.alias}.${column(file, "id")}
      and usage.${workspace} = ${source.alias}.${column(file, "workspace")}
  )`;
}
