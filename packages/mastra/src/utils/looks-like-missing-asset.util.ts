/**
 * Checks whether an unmatched Studio relative path looks like a missing static asset.
 * @param relativePath - Request path relative to the Studio base path
 * @returns True when the path should return 404 instead of SPA `index.html`
 */
export function looksLikeMissingAsset(relativePath: string): boolean {
  if (
    relativePath.startsWith("/assets/") ||
    relativePath.startsWith("/dist/assets/")
  ) {
    return true;
  }

  return /\.[a-z0-9]{1,8}$/i.test(relativePath);
}
