import { normalizeStudioBase } from "@mastra/deployer/build";

import { resolveMastraServerPrefix } from "./resolve-mastra-server-prefix.util.js";

/**
 * Resolves and normalizes the Mastra Studio base path (`${prefix}/studio`).
 * @param prefix - Optional configured Mastra server prefix
 * @returns Normalized Studio base path (defaults to `/api/mastra/studio`)
 */
export function resolveMastraStudioBasePath(prefix?: string): string {
  return normalizeStudioBase(`${resolveMastraServerPrefix(prefix)}/studio`);
}
