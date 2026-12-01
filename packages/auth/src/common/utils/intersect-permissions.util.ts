/**
 * Returns only permissions present in both inputs.
 * @param permissions - Permission names to apply.
 * @param ceiling - Maximum permissions allowed by the owning principal.
 * @returns Requested permissions that also occur in the ceiling.
 * @internal
 */
export function intersectPermissions(
  permissions: readonly string[],
  ceiling: readonly string[],
): string[] {
  const allowed = new Set(ceiling);
  return permissions.filter((permission) => allowed.has(permission));
}
