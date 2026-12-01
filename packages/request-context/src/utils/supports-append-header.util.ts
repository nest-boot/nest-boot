import type { WritableHttpResponseLike } from "../types/writable-http-response-like.type.js";

/**
 * Returns whether the response exposes an appendHeader method.
 * @param response - HTTP response to inspect or update.
 * @returns Whether the response exposes an appendHeader method.
 */
export function supportsAppendHeader(
  response: WritableHttpResponseLike,
): response is Extract<WritableHttpResponseLike, { appendHeader: unknown }> {
  return (
    "appendHeader" in response && typeof response.appendHeader === "function"
  );
}
