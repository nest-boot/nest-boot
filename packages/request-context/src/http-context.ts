import type { HttpRequestLike } from "./interfaces/http-request-like.interface.js";
import type { HttpResponseLike } from "./interfaces/http-response-like.interface.js";
import { REQUEST, RESPONSE } from "./request-context.constants.js";
import { RequestContext } from "./request-context.js";
import type { WritableHttpResponseLike } from "./types/writable-http-response-like.type.js";

/**
 * Returns hTTP request from the active request context.
 * @param helper - HTTP helper whose context is required.
 * @returns HTTP request from the active request context.
 */
export function getHttpRequest(helper: "cookies" | "headers"): HttpRequestLike {
  if (!RequestContext.isActive() || RequestContext.current().type !== "http") {
    throw unavailableError(helper);
  }

  const request = RequestContext.get<HttpRequestLike>(REQUEST);

  if (!request?.headers) {
    throw unavailableError(helper);
  }

  return request;
}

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

/**
 * Returns error explaining that the helper requires an HTTP request context.
 * @param helper - HTTP helper whose context is required.
 * @returns Error explaining that the helper requires an HTTP request context.
 */
function unavailableError(helper: "cookies" | "headers"): Error {
  return new Error(
    `${helper}() is only available within an HTTP request context`,
  );
}
