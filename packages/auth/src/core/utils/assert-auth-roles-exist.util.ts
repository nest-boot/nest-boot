import type { AuthModuleRoles } from "../types/auth-module-roles.type.js";

/**
 * Ensures configured lifecycle roles exist in their role registry.
 * @param roles - Role names and their associated permissions.
 * @param roleNames - Role names to validate.
 * @param option - Configured option to validate.
 */
export function assertAuthRolesExist(
  roles: AuthModuleRoles,
  roleNames: readonly string[],
  option: string,
): void {
  const invalidRoleNames = roleNames.filter(
    (role) =>
      typeof role !== "string" ||
      role.length === 0 ||
      role.trim() !== role ||
      !Object.hasOwn(roles, role),
  );
  if (invalidRoleNames.length > 0) {
    throw new Error(
      `${option} references unknown role${invalidRoleNames.length === 1 ? "" : "s"} ${invalidRoleNames.map((role) => JSON.stringify(role)).join(", ")}`,
    );
  }
}
