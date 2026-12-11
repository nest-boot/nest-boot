export const DEFAULT_FILE_PATH = "files";

/**
 * Normalizes the download route path before Nest adds its global prefix.
 * @param path - Route path relative to the global prefix.
 * @returns Normalized route path without leading or trailing slashes.
 */
export function resolveDownloadPath(path: string | undefined): string {
  return (path ?? DEFAULT_FILE_PATH).replace(/^\/+|\/+$/g, "");
}
