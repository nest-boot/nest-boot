import { normalizeAuthPermissions } from "./normalize-auth-permissions.util.js";

/**
 * Ensures one configured permission list belongs to the available catalog.
 * @param permissions - Permission names to apply.
 * @param availablePermissions - Permission names available in the current catalog.
 * @param option - Configured option to validate.
 */
export function assertAuthPermissionList(
  permissions: readonly string[],
  availablePermissions: readonly string[],
  option: string,
): void {
  try {
    normalizeAuthPermissions(permissions, availablePermissions, option);
  } catch (error) {
    throw new Error(
      error instanceof Error ? error.message : `${option} is invalid`,
      { cause: error },
    );
  }
}
