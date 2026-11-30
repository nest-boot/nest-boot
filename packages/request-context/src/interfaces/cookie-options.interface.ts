/** Attributes used when emitting a `Set-Cookie` response header. */
export interface CookieOptions {
  /** Domain to which the cookie belongs. */
  domain?: string;

  /** Exact expiration time. Numbers are interpreted as Unix milliseconds. */
  expires?: Date | number;

  /** Prevents client-side JavaScript from reading the cookie. */
  httpOnly?: boolean;

  /** Cookie lifetime in seconds. */
  maxAge?: number;

  /** Enables partitioned cookie storage. */
  partitioned?: boolean;

  /** Cookie path. Defaults to `/`. */
  path?: string;

  /** Cookie eviction priority. */
  priority?: "high" | "low" | "medium";

  /** Same-site cookie policy. */
  sameSite?: boolean | "lax" | "none" | "strict";

  /** Restricts the cookie to secure connections. */
  secure?: boolean;
}
