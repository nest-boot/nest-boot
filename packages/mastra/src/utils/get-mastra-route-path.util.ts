import { normalizeRoutePrefix } from "./normalize-route-prefix.util.js";

/**
 * Strips the effective mounted prefix (accounting for NestJS global prefix and Mastra API prefix)
 * from an incoming request path.
 * @param requestPath - Express request path
 * @param prefix - Configured Mastra API prefix
 * @param globalPrefix - Optional NestJS application global prefix
 * @returns Mastra-relative route path, or null when outside the prefix
 */
export function getMastraRoutePath(
  requestPath: string,
  prefix?: string,
  globalPrefix?: string,
): string | null {
  const normalizedPrefix = normalizeRoutePrefix(prefix);
  const normalizedGlobalPrefix = normalizeRoutePrefix(globalPrefix);
  const candidatePrefixes = normalizedGlobalPrefix
    ? [`${normalizedGlobalPrefix}${normalizedPrefix}`, normalizedPrefix]
    : [normalizedPrefix];

  for (const candidatePrefix of candidatePrefixes) {
    if (!candidatePrefix) {
      return requestPath || "/";
    }
    if (
      requestPath === candidatePrefix ||
      requestPath.startsWith(`${candidatePrefix}/`)
    ) {
      const routePath = requestPath.slice(candidatePrefix.length);
      return routePath || "/";
    }
  }

  return null;
}
