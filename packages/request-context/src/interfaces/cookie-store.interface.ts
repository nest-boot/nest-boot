import type { CookieDeleteOptions } from "./cookie-delete-options.interface.js";
import type { CookieOptions } from "./cookie-options.interface.js";
import type { RequestCookie } from "./request-cookie.interface.js";
import type { ResponseCookie } from "./response-cookie.interface.js";

/**
 * Request-scoped cookie access backed by the incoming request and outgoing
 * response headers.
 */
export interface CookieStore {
  /**
   * Finds one incoming cookie by name.
   * @param name - Cookie name
   * @returns The cookie, or `undefined` when it is absent
   */
  get(name: string): RequestCookie | undefined;

  /**
   * Lists incoming cookies, optionally filtered by name.
   * @param name - Optional cookie name
   * @returns Matching cookies in request-header order
   */
  getAll(name?: string): RequestCookie[];

  /**
   * Checks whether an incoming cookie exists.
   * @param name - Cookie name
   * @returns Whether the cookie exists
   */
  has(name: string): boolean;

  /**
   * Emits a `Set-Cookie` response header without changing the incoming snapshot.
   * @param name - Cookie name
   * @param value - Cookie value
   * @param options - Optional response cookie attributes
   * @returns This cookie store
   * @throws {Error} when no writable response exists or headers were already sent
   */
  set(name: string, value: string, options?: CookieOptions): this;

  /**
   * Emits a `Set-Cookie` response header from a structured cookie value.
   * @param cookie - Cookie name, value, and response attributes
   * @returns This cookie store
   */
  set(cookie: ResponseCookie): this;

  /**
   * Emits an expired `Set-Cookie` response header. The path defaults to `/`.
   * @param nameOrOptions - Cookie name, or its name and identifying attributes
   * @returns This cookie store
   * @throws {Error} when no writable response exists or headers were already sent
   */
  delete(nameOrOptions: CookieDeleteOptions | string): this;

  /** @returns The normalized incoming `Cookie` header value. */
  toString(): string;
}
