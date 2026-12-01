import type { CookieOptions } from "@nest-boot/request-context";

import type { AuthCookie } from "../interfaces/auth-cookie.interface.js";

/**
 * Returns hTTP cookie options copied from the auth cookie definition.
 * @param cookie - Cookie definition and its attributes.
 * @returns HTTP cookie options copied from the auth cookie definition.
 */
export function createCookieOptions(cookie: AuthCookie): CookieOptions {
  const { attributes } = cookie;
  return {
    domain: attributes.domain,
    expires: attributes.expires,
    httpOnly: attributes.httpOnly,
    maxAge: attributes.maxAge,
    partitioned: attributes.partitioned,
    path: attributes.path,
    sameSite:
      typeof attributes.sameSite === "string"
        ? (attributes.sameSite.toLowerCase() as CookieOptions["sameSite"])
        : attributes.sameSite,
    secure: attributes.secure,
  };
}
