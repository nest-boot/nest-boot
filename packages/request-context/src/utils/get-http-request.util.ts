import type { HttpRequestLike } from "../interfaces/http-request-like.interface.js";
import { REQUEST } from "../request-context.constants.js";
import { RequestContext } from "../request-context.js";
import { unavailableError } from "./unavailable-error.util.js";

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
