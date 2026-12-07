import type { EntityMetadata, Platform } from "@mikro-orm/core";
import { User, Workspace } from "@nest-boot/auth";

import type { FileMappingOptions } from "../interfaces/file-mapping-options.interface.js";
import { resolveOwnerMetadataScope } from "./resolve-owner-metadata-scope.util.js";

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

  const ownerChecks = owners.map((owner) => {
    const ownerScope = resolveOwnerMetadataScope(owner);
    let scopeCondition: string;
    if (ownerScope === "workspace") {
      const scope = requireWorkspaceScope(owner.className);
      const ownerColumn =
        owner.class === Workspace
          ? column(owner, "id")
          : column(owner, "workspace");
      scopeCondition = `${scope.guard} and ${target}.${ownerColumn} = ${ref}.${scope.refColumn}`;
    } else {
      const scope = requireUserScope(owner.className);
      const ownerColumn =
        owner.class === User ? column(owner, "id") : column(owner, "user");
      scopeCondition = `${scope.guard} and ${target}.${ownerColumn} = ${ref}.${scope.refColumn}`;
    }

    return `(${column(reference, "ownerType")} = ${platform.quoteValue(owner.tableName)} and exists (
      select 1 from ${table(owner)} as ${target}
      where ${target}.${column(owner, "id")} = ${ref}.${column(reference, "ownerId")}
        and ${scopeCondition}
    ))`;
  });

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
