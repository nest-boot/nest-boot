import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";

import type { Response as ExpressResponse } from "express";

/**
 * Forwards a Fetch response without buffering the rendered document.
 * @param response - Start response.
 * @param res - Express response, possibly carrying cookies set by earlier middleware.
 */
export async function sendResponse(
  response: Response,
  res: ExpressResponse,
): Promise<void> {
  if (res.destroyed) {
    await response.body?.cancel();
    return;
  }
  res.statusCode = response.status;
  for (const [key, value] of response.headers) {
    if (key === "set-cookie") {
      res.appendHeader(key, value);
    } else {
      res.setHeader(key, value);
    }
  }
  if (!response.body || res.req.method === "HEAD") {
    await response.body?.cancel();
    res.end();
    return;
  }
  // A Node Readable cancels a pending Web Stream read when the socket closes.
  await pipeline(
    Readable.fromWeb(response.body as ReadableStream<Uint8Array>),
    res,
  );
}
