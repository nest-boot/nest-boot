import type { ServerEntry } from "@tanstack/react-start/server-entry";
import type { RequestHandler } from "express";
import { NodeRequest } from "srvx/node";

import { sendResponse } from "./send-response.util.js";

/**
 * Adapts unmatched Express requests to the Start Fetch handler.
 * @param entry - Resolved Start handler.
 * @returns A streaming Express fallback.
 * @throws {TypeError} If the server entry has no fetch method.
 */
export function createStartHandler(entry: ServerEntry): RequestHandler {
  if (typeof entry?.fetch !== "function") {
    throw new TypeError(
      "TanStack Start server entry must export a default object with fetch().",
    );
  }
  return async (req, res, next) => {
    req.url = req.originalUrl;
    try {
      const request = new NodeRequest({ req, res });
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
      const response = await entry.fetch(request);
      await sendResponse(response, res, request.signal);
    } catch (err) {
      if (res.destroyed) {
        return;
      }
      if (res.headersSent) {
        res.destroy(err instanceof Error ? err : undefined);
      } else {
        next(err);
      }
    }
  };
}
