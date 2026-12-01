import type { ResponseCookie } from "../interfaces/response-cookie.interface.js";

/**
 * Returns response cookie with normalized expiration and default path.
 * @param cookie - Cookie definition and its attributes.
 * @returns Response cookie with normalized expiration and default path.
 */
export function normalizeResponseCookie(cookie: ResponseCookie) {
  return {
    ...cookie,
    expires:
      typeof cookie.expires === "number"
        ? new Date(cookie.expires)
        : cookie.expires,
    path: cookie.path ?? "/",
  };
}
