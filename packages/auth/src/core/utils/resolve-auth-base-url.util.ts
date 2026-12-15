import { getBaseURL } from "better-auth";

/**
 * Resolves the public URL without letting its pathname override the HTTP mount.
 * @param baseURL - Configured origin or full authentication URL.
 * @param basePath - Absolute path served by the authentication handler.
 * @returns Normalized public URL, or an empty value for request-derived URLs.
 * @throws {Error} If the configured URL conflicts with the HTTP mount.
 * @internal
 */
export function resolveAuthBaseURL(
  baseURL: string | undefined,
  basePath: string,
): string | undefined {
  const url = (getBaseURL(baseURL, "/") ?? baseURL)?.replace(/\/+$/g, "");
  if (url) {
    const pathname = new URL(url).pathname.replace(/\/+$/g, "");
    if (pathname && pathname !== basePath) {
      throw new Error(
        `Auth baseURL pathname must match the effective basePath (${basePath}). Configure baseURL, AUTH_URL, or APP_URL with the public origin or matching auth path.`,
      );
    }
  }
  return url;
}
