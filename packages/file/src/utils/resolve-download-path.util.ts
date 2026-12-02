export const DEFAULT_FILE_PATH = "files";

/**
 * Resolves static route segments before Nest adds its global prefix.
 * @param path - Route path relative to the global prefix.
 * @returns Normalized route path without leading or trailing slashes.
 */
export function resolveDownloadPath(path: string | undefined): string {
  const normalized = (path ?? DEFAULT_FILE_PATH).replace(/^\/+|\/+$/g, "");
  const invalid = normalized
    .split("/")
    .some(
      (segment) =>
        !/^[a-zA-Z0-9._~-]+$/.test(segment) ||
        segment === "." ||
        segment === "..",
    );

  if (invalid) {
    throw new Error(
      "Storage download path must contain only static URL segments",
    );
  }
  return normalized;
}
