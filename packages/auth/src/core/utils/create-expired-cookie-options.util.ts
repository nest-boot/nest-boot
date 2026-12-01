import type { CookieOptions } from "@nest-boot/request-context";

import type { AuthCookie } from "../interfaces/auth-cookie.interface.js";
import { createCookieOptions } from "./create-cookie-options.util.js";

/**
 * Returns cookie attributes that remove the cookie immediately.
 * @param cookie - Cookie definition and its attributes.
 * @returns Cookie attributes that remove the cookie immediately.
 */
export function createExpiredCookieOptions(cookie: AuthCookie): CookieOptions {
  return {
    ...createCookieOptions(cookie),
    expires: new Date(0),
    maxAge: 0,
  };
}
