import type { RequestHandler } from "express";
import { BodyTooLargeError, createBodyTooLargeError } from "srvx/body-limit";
import { NodeRequest } from "srvx/node";

import type { TanStackStartServerEntry } from "../interfaces/tan-stack-start-server-entry.interface.js";
import { sendResponse } from "./send-response.util.js";

/**
 * Adapts unmatched Express requests to the Start Fetch handler.
 * @param entry - Resolved Start handler.
 * @param limit - Maximum request body size in bytes.
 * @returns A streaming Express fallback.
 * @throws {TypeError} If the server entry has no fetch method.
 */
export function createStartHandler(
  entry: TanStackStartServerEntry,
  limit = 1024 * 1024,
): RequestHandler {
  if (typeof entry?.fetch !== "function") {
    throw new TypeError(
      "TanStack Start server entry must export a default object with fetch().",
    );
  }
  return async (req, res, next) => {
    req.url = req.originalUrl;
    try {
      if (Number(req.headers["content-length"]) > limit) {
        throw createBodyTooLargeError(limit);
      }
      const request = new NodeRequest({
        req,
        res,
        maxRequestBodySize: limit,
      });
      // Express owns the proxy trust policy. Keep srvx's parsed path and query.
      const url = request._url;
      const protocol = req.secure ? "https:" : "http:";
      const host = req.host;
      if (url && (protocol !== url.protocol || host !== req.headers.host)) {
        url.protocol = protocol;
        if (host) {
          // Assigning a host without a port would retain the internal listener port.
          url.port = "";
          url.host = host;
        }
      }
      const response = await entry.fetch(request, { context: {} });
      await sendResponse(response, res, request.signal);
    } catch (err) {
      if (res.destroyed) {
        return;
      }
      if (res.headersSent) {
        res.destroy(err instanceof Error ? err : undefined);
      } else if (err instanceof BodyTooLargeError) {
        // A streamed request may still have unread bytes after the limit.
        res.setHeader("Connection", "close");
        res.sendStatus(413);
      } else {
        next(err);
      }
    }
  };
}
