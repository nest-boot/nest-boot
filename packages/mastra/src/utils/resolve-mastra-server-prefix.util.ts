import { DEFAULT_MASTRA_SERVER_PREFIX } from "../mastra.constants.js";

/**
 * Resolves and normalizes the Mastra HTTP server route prefix.
 * @param prefix - Optional configured prefix
 * @returns Normalized server prefix (defaults to `/api/mastra`)
 * @throws {Error} When the prefix contains a parent path, query or fragment.
 */
export function resolveMastraServerPrefix(prefix?: string): string {
  const path = (prefix ?? DEFAULT_MASTRA_SERVER_PREFIX).trim();
  if (path.includes("..") || path.includes("?") || path.includes("#")) {
    throw new Error(
      `Invalid base path: "${path}". Base path cannot contain '..', '?', or '#'`,
    );
  }
  const segments = path.split("/").filter(Boolean);
  return segments.length ? "/" + segments.join("/") : "/api";
}
