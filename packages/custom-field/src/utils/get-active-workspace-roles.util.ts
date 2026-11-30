import { WorkspaceRole } from "@nest-boot/auth";

/**
 * @param roles - Stored field role restriction, or null for unrestricted access.
 * @returns The roles still registered in the application, preserving an empty restriction.
 */
export function getActiveWorkspaceRoles(
  roles: readonly WorkspaceRole[] | null,
) {
  if (roles == null) {
    return null;
  }
  const registered = new Set(Object.values(WorkspaceRole));
  return roles.filter((role) => registered.has(role));
}
