/**
 * Normalizes Better Auth's absolute mount independently of the Nest prefix.
 * @param basePath - Public authentication path.
 * @returns The same path used for HTTP registration and Better Auth callbacks.
 * @internal
 */
export function resolveAuthBasePath(basePath = "/api/auth"): string {
  return `/${basePath.replace(/^\/+|\/+$/g, "")}`;
}
