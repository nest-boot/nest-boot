import type { BetterAuthOptions } from "better-auth";

/**
 * Rejects public URLs whose pathname would override the middleware mount.
 * @param baseURL - Configured public URL from options or the environment
 * @param basePath - Effective authentication mount
 */
export function assertAuthBaseURL(
  baseURL: BetterAuthOptions["baseURL"],
  basePath: string,
): void {
  if (typeof baseURL !== "string" || !baseURL) {
    return;
  }
  const pathname = new URL(baseURL).pathname.replace(/\/+$/g, "");
  if (pathname && pathname !== basePath) {
    throw new Error(
      `Auth baseURL pathname must match the effective basePath (${basePath}). Configure baseURL, AUTH_URL, or APP_URL with the public origin or matching auth path.`,
    );
  }
}
