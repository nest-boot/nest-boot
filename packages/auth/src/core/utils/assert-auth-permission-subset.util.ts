/**
 * Ensures every permission in one configured list is allowed by another.
 * @param permissions - Permission names to apply.
 * @param allowedPermissions - Permission ceiling for the assignment.
 * @param option - Configured option to validate.
 * @param allowedOption - Option name used when reporting invalid grants.
 */
export function assertAuthPermissionSubset(
  permissions: readonly string[],
  allowedPermissions: readonly string[],
  option: string,
  allowedOption = "apiKey.allowedPermissions",
): void {
  const allowedPermissionSet = new Set(allowedPermissions);
  const disallowedPermissions = permissions.filter(
    (permission) => !allowedPermissionSet.has(permission),
  );
  if (disallowedPermissions.length > 0) {
    throw new Error(
      `${option} contains permissions outside ${allowedOption}: ${disallowedPermissions.join(", ")}`,
    );
  }
}
