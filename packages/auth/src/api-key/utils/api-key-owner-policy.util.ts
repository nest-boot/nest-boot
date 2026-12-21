import type { PolicyCallback, PolicyDef } from "@mikro-orm/core";

import { quoteSqlIdentifier } from "./quote-sql-identifier.util.js";

/**
 * Restricts request-role access to user and selected-workspace credentials.
 * System credentials are managed exclusively through administrator-session services.
 * @param user - Whether personal keys are registered.
 * @param workspace - Whether member owners are registered.
 * @returns Identical owner predicates for reads and writes.
 */
export function apiKeyOwnerPolicy(
  user: boolean,
  workspace: boolean,
): PolicyDef {
  const predicate: PolicyCallback<Record<string, string>> = (columns) => {
    const kind = quoteSqlIdentifier(columns.kind);
    const clauses: string[] = [];
    if (user) {
      clauses.push(
        `(${kind} = 'user' AND ${quoteSqlIdentifier(columns.user)} = nullif(current_setting('app.auth.user.id', true), '')::uuid)`,
      );
    }
    if (workspace) {
      clauses.push(
        `(${kind} = 'workspace_member' AND nullif(current_setting('app.auth.workspace_member.id', true), '') IS NOT NULL AND EXISTS (SELECT 1 FROM "workspace_member" WHERE "workspace_member"."id" = ${quoteSqlIdentifier(columns.member)} AND "workspace_member"."workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid))`,
      );
    }
    return clauses.length ? `(${clauses.join(" OR ")})` : "false";
  };

  return {
    command: "all",
    roles: ["authenticated"],
    using: predicate,
    check: predicate,
  };
}
