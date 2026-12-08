import { assertCanGrantPermissions } from "../../common/utils/assert-can-grant-permissions.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { resolveRolePermissions } from "../../common/utils/resolve-role-permissions.util.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { normalizeAuthRoles } from "../../core/utils/normalize-auth-roles.util.js";

/**
 * Validates workspace roles and verifies the caller can grant their permissions.
 * @param authOptions - Authentication module configuration.
 * @param role - Role name or list of role names to validate.
 * @returns Validated role names.
 */
export function normalizeWorkspaceGrantedRoles(
  authOptions: AuthModuleOptions,
  role: string | readonly string[],
): string[] {
  const { roles: configuredRoles } = resolveAuthCatalog(
    authOptions,
    "workspace",
  );
  const roles = normalizeAuthRoles(role, configuredRoles);
  assertCanGrantPermissions(
    authOptions,
    "workspace",
    resolveRolePermissions(authOptions, "workspace", roles),
  );
  return roles;
}
