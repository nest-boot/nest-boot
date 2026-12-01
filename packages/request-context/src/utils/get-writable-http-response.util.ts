import type { HttpResponseLike } from "../interfaces/http-response-like.interface.js";
import { RESPONSE } from "../request-context.constants.js";
import { RequestContext } from "../request-context.js";
import type { WritableHttpResponseLike } from "../types/writable-http-response-like.type.js";

/**
 * Returns hTTP response that can accept cookie header changes.
 * @returns HTTP response that can accept cookie header changes.
 */
export function getWritableHttpResponse(): WritableHttpResponseLike {
  if (!RequestContext.isActive() || RequestContext.current().type !== "http") {
    throw new Error("Cookie writes require a writable HTTP response context");
  }

  const response = RequestContext.get<HttpResponseLike>(RESPONSE);

  if (!response) {
    throw new Error("Cookie writes require a writable HTTP response context");
  }

  if (response.headersSent) {
    throw new Error(
      "Cookie writes are not allowed after response headers have been sent",
    );
  }

  if (
    typeof response.appendHeader !== "function" &&
    (typeof response.getHeader !== "function" ||
      typeof response.setHeader !== "function")
  ) {
    throw new Error("Cookie writes require a writable HTTP response context");
  }

  return response as WritableHttpResponseLike;
}
