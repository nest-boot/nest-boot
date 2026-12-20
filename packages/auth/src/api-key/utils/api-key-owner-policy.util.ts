import type { PolicyCallback, PolicyDef } from "@mikro-orm/core";
import { primaryKeySql } from "@nest-boot/database";

import { User } from "../../core/entities/user.entity.js";
import { quoteSqlIdentifier } from "./quote-sql-identifier.util.js";
import { resolveApiKeyOwnerColumns } from "./resolve-api-key-owner-columns.util.js";

/**
 * Restricts request-role access to user and selected-workspace credentials.
 * System credentials are managed exclusively through administrator-session services.
 * @param workspace - Whether member owners are registered.
 * @returns Identical owner predicates for reads and writes.
 */
export function apiKeyOwnerPolicy(workspace: boolean): PolicyDef {
  const predicate: PolicyCallback<Record<string, string>> = primaryKeySql(
    () => User,
    (columns, type) => {
      const { ownerType: rawOwnerType, ownerId: rawOwnerId } =
        resolveApiKeyOwnerColumns(columns);
      const ownerType = quoteSqlIdentifier(rawOwnerType);
      const ownerId = quoteSqlIdentifier(rawOwnerId);
      const user = `(${ownerType} = 'user' AND ${ownerId} = nullif(current_setting('app.auth.user.id', true), '')::${type})`;
      return workspace
        ? `(${user} OR (${ownerType} = 'workspace_member' AND nullif(current_setting('app.auth.workspace_member.id', true), '') IS NOT NULL AND EXISTS (SELECT 1 FROM "workspace_member" WHERE "workspace_member"."id" = ${ownerId} AND "workspace_member"."workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::${type})))`
        : user;
    },
  );

  return {
    command: "all",
    roles: ["authenticated"],
    using: predicate,
    check: predicate,
  };
}
