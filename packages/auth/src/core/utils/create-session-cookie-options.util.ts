import type { CookieOptions } from "@nest-boot/request-context";

import type { AuthCookie } from "../interfaces/auth-cookie.interface.js";
import { createCookieOptions } from "./create-cookie-options.util.js";

/**
 * Returns cookie attributes with expiration derived from the session configuration.
 * @param cookie - Cookie definition and its attributes.
 * @returns Cookie attributes with expiration derived from the session configuration.
 */
export function createSessionCookieOptions(cookie: AuthCookie): CookieOptions {
  const options = createCookieOptions(cookie);
  delete options.maxAge;
  return options;
}
