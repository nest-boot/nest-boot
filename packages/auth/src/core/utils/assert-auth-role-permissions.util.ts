import type { AuthModuleRoles } from "../types/auth-module-roles.type.js";

const identifier = "[a-z][a-z0-9]*(?:-[a-z0-9]+)*";
const rolePattern = new RegExp(`^${identifier}$`, "u");
const permissionPattern = new RegExp(
  `^(?:${identifier}[.])?${identifier}:${identifier}$`,
  "u",
);

/**
 * Ensures every role grant belongs to its scope's permission catalog.
 * @param roles - Role names and their associated permissions.
 * @param permissions - Permission names to apply.
 * @param scope - Authorization scope to apply.
 */
export function assertAuthRolePermissions(
  roles: AuthModuleRoles,
  permissions: readonly string[],
  scope: "user" | "workspace",
): void {
  for (const permission of permissions) {
    if (
      typeof permission !== "string" ||
      !permissionPattern.test(permission) ||
      (scope === "workspace" && permission.startsWith("admin."))
    ) {
      throw new Error(
        `Invalid ${scope} permission name: ${JSON.stringify(permission)}`,
      );
    }
  }
  const availablePermissions = new Set(permissions);

  for (const [role, rolePermissions] of Object.entries(roles)) {
    if (!rolePattern.test(role) || ["true", "false", "null"].includes(role)) {
      throw new Error(`Invalid ${scope} role name: ${JSON.stringify(role)}`);
    }
    const unknownPermissions = rolePermissions.filter(
      (permission) => !availablePermissions.has(permission),
    );
    if (unknownPermissions.length > 0) {
      throw new Error(
        `Role "${role}" contains unknown ${scope} permissions: ${unknownPermissions.join(", ")}`,
      );
    }
  }
}
