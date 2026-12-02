import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { isAuthPermissionEnabled } from "../../core/utils/is-auth-permission-enabled.util.js";
import { resolveAuthPermissions } from "../../core/utils/resolve-auth-permissions.util.js";
import { resolveAuthCatalog } from "./resolve-auth-catalog.util.js";

/**
 * Resolves role grants using the same feature switches as the issuer ceiling.
 * @param options - Authentication feature configuration.
 * @param scope - Identity scope being delegated.
 * @param roles - Roles proposed for the receiving identity.
 * @returns Grants that these roles confer with the current features enabled.
 * @internal
 */
export function resolveRolePermissions(
  options: AuthModuleOptions,
  scope: "user" | "workspace",
  roles: readonly string[],
): string[] {
  return resolveAuthPermissions(
    roles,
    [],
    resolveAuthCatalog(options, scope).roles,
  ).filter((permission) => isAuthPermissionEnabled(options, scope, permission));
}
