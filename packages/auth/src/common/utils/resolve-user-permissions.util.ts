import { DEFAULT_USER_ROLE } from "../../core/constants/user.constants.js";
import type { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { isAuthPermissionEnabled } from "../../core/utils/is-auth-permission-enabled.util.js";
import { resolveAuthPermissions } from "../../core/utils/resolve-auth-permissions.util.js";
import { resolveAuthCatalog } from "./resolve-auth-catalog.util.js";

/**
 * Resolves an owner's grants independently of the requesting credential.
 * @param options - Authentication module configuration.
 * @param user - The user whose account is being accessed.
 * @returns Effective permissions from the user's roles and direct grants.
 * @internal
 */
export function resolveUserPermissions(
  options: AuthModuleOptions,
  user: User,
): string[] {
  return resolveAuthPermissions(
    user.roles ?? [options.features?.user?.defaultRole ?? DEFAULT_USER_ROLE],
    user.permissions ?? [],
    resolveAuthCatalog(options, "user").roles,
  ).filter((permission) =>
    isAuthPermissionEnabled(options, "user", permission),
  );
}
