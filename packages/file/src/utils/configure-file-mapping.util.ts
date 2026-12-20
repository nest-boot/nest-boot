import type { EntityMetadata, Platform } from "@mikro-orm/core";
import { User, Workspace } from "@nest-boot/auth";

import type { FileMappingOptions } from "../interfaces/file-mapping-options.interface.js";
import { resolveOwnerMetadataScope } from "./resolve-owner-metadata-scope.util.js";

/**
 * MikroORM compares WHEN verbatim with information_schema.triggers.action_condition.
 * PostgreSQL removes quotes from conventional ID columns and retains required quotes.
 * For other simple names the server's keyword list determines the spelling.
 * @param field - Physical column name from discovery.
 * @param quoted - Identifier quoted by the database platform.
 * @returns A stable WHEN expression, or undefined to check inside the function.
 */
function ownerKeyChanged(field: string, quoted: string): string | undefined {
  let column = quoted;
  if (/^[a-z_][a-z0-9_]*$/.test(field)) {
    if (field !== "id" && !field.endsWith("_id")) {
      return undefined;
    }
    column = field;
  }
  return `(new.${column} IS DISTINCT FROM old.${column})`;
}

/**
 * Binds user/workspace access and usage checks to this connection's discovered SQL mappings.
 * @param file - File entity mapping.
 * @param reference - File reference entity mapping.
 * @param owners - Registered owner mappings.
 * @param platform - Database platform used to quote identifiers and values.
 * @param options - Enabled file ownership scopes.
 * @param options.user - Whether user-owned files are enabled.
 * @param options.workspace - Whether workspace-owned files are enabled.
 */
export function configureFileMapping(
  file: EntityMetadata,
  reference: EntityMetadata,
  owners: readonly EntityMetadata[],
  platform: Platform,
  { user = true, workspace = true }: FileMappingOptions = {},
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
  const fileId = column(reference, "file");
  const refUser = user ? column(reference, "user") : undefined;
  const refWorkspace = workspace ? column(reference, "workspace") : undefined;
  const fileUser = user ? column(file, "user") : undefined;
  const fileWorkspace = workspace ? column(file, "workspace") : undefined;

  const userScope =
    refUser && fileUser
      ? {
          refColumn: refUser,
          fileColumn: fileUser,
          guard: `${ref}.${refUser} is not null${refWorkspace ? ` and ${ref}.${refWorkspace} is null` : ""}`,
        }
      : undefined;

  const workspaceScope =
    refWorkspace && fileWorkspace
      ? {
          refColumn: refWorkspace,
          fileColumn: fileWorkspace,
          guard: `${ref}.${refWorkspace} is not null${refUser ? ` and ${ref}.${refUser} is null` : ""}`,
        }
      : undefined;

  const requireUserScope = (className: string) => {
    if (!userScope) {
      throw new Error(
        `File reference owner ${className} requires user file support`,
      );
    }
    return userScope;
  };

  const requireWorkspaceScope = (className: string) => {
    if (!workspaceScope) {
      throw new Error(
        `File reference owner ${className} requires workspace file support`,
      );
    }
    return workspaceScope;
  };

  const ownerType = column(reference, "ownerType");
  const ownerId = column(reference, "ownerId");
  const ownerLocks: string[] = [];
  const ownerChecks = owners.map((owner) => {
    const ownerScope = resolveOwnerMetadataScope(owner);
    const scope =
      ownerScope === "workspace"
        ? requireWorkspaceScope(owner.className)
        : requireUserScope(owner.className);
    const scopeProperty =
      owner.class === Workspace || owner.class === User ? "id" : ownerScope;
    const scopeColumn = column(owner, scopeProperty);
    const id = column(owner, "id");
    const ownerName = platform.quoteValue(owner.tableName);
    const type = owner.properties.id.columnTypes[0];
    if (type !== "uuid" && type !== "bigint" && type !== "text") {
      throw new Error(
        `Unsupported file reference owner key type for ${owner.className}: ${type}`,
      );
    }

    owner.triggers.push({
      name: "delete_file_references",
      timing: "after",
      events: ["delete"],
      body: `delete from ${table(reference)} where ${ownerType} = ${ownerName} and ${ownerId} = old.${id}::text; return old;`,
    });

    const keyChanged = ownerKeyChanged(owner.properties.id.fieldNames[0], id);
    const scopeChanged = ownerKeyChanged(
      owner.properties[scopeProperty].fieldNames[0],
      scopeColumn,
    );
    const when =
      scopeColumn === id
        ? keyChanged
        : keyChanged && scopeChanged && `(${keyChanged} OR ${scopeChanged})`;
    const guard = when
      ? ""
      : `if new.${id} is not distinct from old.${id} and new.${scopeColumn} is not distinct from old.${scopeColumn} then return new; end if; `;
    // A custom scope column need not be a key. Serialize scope moves with
    // reference writers without blocking ordinary updates to the owner.
    const lock =
      scopeColumn === id
        ? ""
        : `perform 1 from ${table(owner)} where ${id} = new.${id} for update; `;
    owner.triggers.push({
      name: "restrict_file_owner_key_update",
      timing: "after",
      events: ["update"],
      when,
      body: `${guard}${lock}if exists (
        select 1 from ${table(reference)} where ${ownerType} = ${ownerName} and ${ownerId} = old.${id}::text
      ) then raise exception 'Cannot change a referenced file owner ID or scope' using errcode = '23503'; end if;
      return new;`,
    });

    // Serialize inserts with hard deletes, including writes by roles exempt from RLS.
    // Require the canonical text form so alternate spellings cannot bypass the unique key.
    ownerLocks.push(`when ${ownerName} then
        perform 1 from ${table(owner)} as ${target}
        where ${target}.${id} = new.${ownerId}::${type}
          and ${target}.${id}::text = new.${ownerId}
          and ${target}.${scopeColumn} = new.${scope.refColumn}
        for key share of ${target};`);

    // Keep the cast inside CASE. PostgreSQL can reorder AND terms across owner types.
    return `(${ref}.${ownerType} = ${ownerName} and exists (
      select 1 from ${table(owner)} as ${target}
      where ${target}.${id} = case when ${ref}.${ownerType} = ${ownerName} then ${ref}.${ownerId}::${type} else null end
        and ${scope.guard} and ${target}.${scopeColumn} = ${ref}.${scope.refColumn}
    ))`;
  });

  if (ownerLocks.length) {
    reference.triggers.push({
      name: "check_file_owner",
      timing: "after",
      events: ["insert", "update"],
      body: `case new.${ownerType} ${ownerLocks.join(" ")} end case;
      if not found then raise exception 'File reference owner does not exist in this scope' using errcode = '23503'; end if;
      return new;`,
    });
  }

  const fileScopeChecks: string[] = [];
  if (userScope) {
    fileScopeChecks.push(
      `(${userScope.guard} and ${asset}.${userScope.fileColumn} = ${ref}.${userScope.refColumn})`,
    );
  }
  if (workspaceScope) {
    fileScopeChecks.push(
      `(${workspaceScope.guard} and ${asset}.${workspaceScope.fileColumn} = ${ref}.${workspaceScope.refColumn})`,
    );
  }
  const fileScopePredicate =
    fileScopeChecks.length > 1
      ? `(${fileScopeChecks.join(" or ")})`
      : (fileScopeChecks[0] ?? "false");

  reference.policies.push({
    name: "file_reference_target_scope",
    type: "restrictive",
    roles: ["authenticated"],
    using: "true",
    check: `exists (
      select 1 from ${table(file)}
      where ${asset}.${column(file, "id")} = ${ref}.${fileId} and ${asset}.${column(file, "status")} = 'ready'
        and ${fileScopePredicate}
      for share of ${asset}
    ) and (${ownerChecks.join(" or ") || "false"})`,
  });

  const usageChecks: string[] = [];
  if (userScope) {
    usageChecks.push(
      `usage.${userScope.refColumn} = __FILE_ALIAS__.${userScope.fileColumn}`,
    );
  }
  if (workspaceScope) {
    usageChecks.push(
      `usage.${workspaceScope.refColumn} = __FILE_ALIAS__.${workspaceScope.fileColumn}`,
    );
  }
  const usageTemplate =
    usageChecks.length > 1
      ? `(${usageChecks.join(" or ")})`
      : (usageChecks[0] ?? "false");

  file.properties.isUsed.formula = (_columns, source) => `exists (
    select 1 from ${table(reference)} as usage
    where usage.${fileId} = ${source.alias}.${column(file, "id")}
      and ${usageTemplate.replaceAll("__FILE_ALIAS__", source.alias)}
  )`;
}
