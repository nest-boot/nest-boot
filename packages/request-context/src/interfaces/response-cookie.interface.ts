import type { CookieOptions } from "./cookie-options.interface.js";
import type { RequestCookie } from "./request-cookie.interface.js";

/** A cookie and its response attributes. */
export interface ResponseCookie extends CookieOptions, RequestCookie {}
