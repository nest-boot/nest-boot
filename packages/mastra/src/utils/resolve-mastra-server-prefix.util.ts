import { normalizeStudioBase } from "@mastra/deployer/build";

import { DEFAULT_MASTRA_SERVER_PREFIX } from "../mastra.constants.js";

/**
 * Resolves and normalizes the Mastra HTTP server route prefix.
 * @param prefix - Optional configured prefix
 * @returns Normalized server prefix (defaults to `/api/mastra`)
 */
export function resolveMastraServerPrefix(prefix?: string): string {
  if (prefix !== undefined && typeof prefix !== "string") {
    throw new Error("Mastra server.prefix must be a string");
  }
  return normalizeStudioBase(prefix ?? DEFAULT_MASTRA_SERVER_PREFIX) || "/api";
}
