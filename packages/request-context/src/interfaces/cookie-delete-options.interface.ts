import type { CookieOptions } from "./cookie-options.interface.js";

/** Attributes used to identify a cookie that should be deleted. */
export interface CookieDeleteOptions extends Omit<
  CookieOptions,
  "expires" | "maxAge"
> {
  /** Cookie name. */
  name: string;
}
