import { cookies } from "@nest-boot/request-context";

import type { AuthCookie } from "../interfaces/auth-cookie.interface.js";
import { createExpiredCookieOptions } from "./create-expired-cookie-options.util.js";
import { isCookieChunk } from "./is-cookie-chunk.util.js";

/**
 * Expires the session cookie and all of its numbered chunks.
 * @param cookieStore - Response cookie store to update.
 * @param cookie - Cookie definition and its attributes.
 */
export function expireCookieAndChunks(
  cookieStore: ReturnType<typeof cookies>,
  cookie: AuthCookie,
): void {
  const options = createExpiredCookieOptions(cookie);
  cookieStore.set(cookie.name, "", options);

  for (const { name } of cookieStore.getAll()) {
    if (isCookieChunk(name, cookie.name)) {
      cookieStore.set(name, "", options);
    }
  }
}
