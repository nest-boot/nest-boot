import type { PolicyDef } from "@mikro-orm/core";

import type { ScopePolicyOptions } from "../../interfaces/scope-policy-options.interface.js";
import { createScopePolicy } from "./create-scope-policy.util.js";

/**
 * Creates a native permissive RLS policy matching app.auth.workspace.id.
 * Defaults to `type: "uuid"`, `property: "workspace"`, `command: "all"` for the
 * authenticated database role. Does not query the parent workspace or replace
 * service authorization. Missing/empty session identifiers match no rows.
 * Requires a single-column mapping and a matching explicit SQL type.
 * Compose in Entity.policies; no Filter or discovery hook is required.
 * @param options - Configuration for this operation.
 * @returns Native policy scoped to the current workspace identifier.
 */
export function workspaceScopePolicy(
  options: ScopePolicyOptions = {},
): PolicyDef {
  return createScopePolicy("workspace", options);
}
