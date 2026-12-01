import type { WritableHttpResponseLike } from "../types/writable-http-response-like.type.js";
import { supportsAppendHeader } from "./supports-append-header.util.js";

/**
 * Appends a Set-Cookie value without discarding existing cookies.
 * @param response - HTTP response to inspect or update.
 * @param value - Value to inspect or transform.
 */
export function appendSetCookie(
  response: WritableHttpResponseLike,
  value: string,
): void {
  if (supportsAppendHeader(response)) {
    response.appendHeader("Set-Cookie", value);
    return;
  }

  const current = response.getHeader("Set-Cookie");
  const values =
    current === undefined
      ? []
      : Array.isArray(current)
        ? current.map(String)
        : [String(current)];

  response.setHeader("Set-Cookie", [...values, value]);
}
