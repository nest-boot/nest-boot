import { stringifyCookie } from "cookie";

import type { RequestCookie } from "../interfaces/request-cookie.interface.js";

/**
 * Returns whether the cookie can be safely serialized.
 * @param cookie - Cookie definition and its attributes.
 * @returns Whether the cookie can be safely serialized.
 */
export function isSerializableCookie(cookie: RequestCookie): boolean {
  try {
    stringifyCookie({ [cookie.name]: cookie.value });
    return true;
  } catch {
    return false;
  }
}
