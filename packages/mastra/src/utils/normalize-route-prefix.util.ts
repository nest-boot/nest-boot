/**
 * Normalizes a route prefix to either empty string or a leading-slash path without trailing slashes.
 * @param prefix - Raw prefix string
 * @returns Normalized route prefix
 */
export function normalizeRoutePrefix(prefix?: string): string {
  let normalized = prefix?.trim() ?? "";
  if (normalized && !normalized.startsWith("/")) {
    normalized = `/${normalized}`;
  }
  while (normalized.endsWith("/")) {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
}
