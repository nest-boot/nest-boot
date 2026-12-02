import type { AuthModuleRoles } from "../types/auth-module-roles.type.js";

/**
 * Resolves role grants and direct permissions into one permission list.
 * @param assignedRoles - Roles currently assigned to the principal.
 * @param directPermissions - Permissions granted directly to the principal.
 * @param roles - Role names and their associated permissions.
 * @returns Unique permissions granted by assigned roles or direct grants.
 */
export function resolveAuthPermissions(
  assignedRoles: readonly string[],
  directPermissions: readonly string[],
  roles: AuthModuleRoles,
): string[] {
  return [
    ...new Set([
      ...assignedRoles.flatMap((role) =>
        Object.hasOwn(roles, role) ? (roles[role] ?? []) : [],
      ),
      ...directPermissions,
    ]),
  ];
}
