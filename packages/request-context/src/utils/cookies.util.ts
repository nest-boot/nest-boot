import type { CookieStore } from "../interfaces/cookie-store.interface.js";
import { RequestCookieStore } from "../request-cookie-store.js";
import { getHeader } from "./get-header.util.js";
import { getHttpRequest } from "./get-http-request.util.js";

/**
 * Returns a request-scoped cookie store for the current HTTP request.
 * Read operations use a snapshot of the incoming cookies, while write
 * operations append independent `Set-Cookie` values to the current response.
 * @returns A synchronous cookie store for the current request
 * @throws {Error} when called outside an HTTP request context
 */
export function cookies(): CookieStore {
  const request = getHttpRequest("cookies");
  const cookieHeader = getHeader(request.headers, "cookie");

  return new RequestCookieStore(cookieHeader);
}
