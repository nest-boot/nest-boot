/**
 * Returns a deduplicated configured permission catalog.
 * @param permissions - Permission names to apply.
 * @returns Unique permission names in the catalog.
 */
export function listAuthPermissions(permissions: readonly string[]): string[] {
  return [...new Set(permissions)];
}
