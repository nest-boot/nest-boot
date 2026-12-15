import { once } from "node:events";
import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";

import type { Response as ExpressResponse } from "express";

/**
 * Forwards a Fetch response without buffering the rendered document.
 * @param response - Start response.
 * @param res - Express response, possibly carrying cookies set by earlier middleware.
 * @param signal - Aborts pending reads and backpressure waits on disconnect.
 */
export async function sendResponse(
  response: Response,
  res: ExpressResponse,
  signal: AbortSignal,
): Promise<void> {
  if (res.destroyed) {
    await response.body?.cancel();
    return;
  }
  // Until the first write, Nest can still render an independent error response.
  const commitHeaders = () => {
    if (res.headersSent) {
      return;
    }
    res.statusCode = response.status;
    for (const [key, value] of response.headers) {
      if (key === "set-cookie") {
        res.appendHeader(key, value);
      } else if (key === "vary") {
        res.vary(value);
      } else {
        res.setHeader(key, value);
      }
    }
  };

  if (!response.body || res.req.method === "HEAD") {
    await response.body?.cancel();
  } else {
    // Cancel the renderer even when the socket is waiting for drain.
    const body = Readable.fromWeb(response.body as ReadableStream<Uint8Array>, {
      signal,
    });
    for await (const chunk of body) {
      commitHeaders();
      if (!res.write(chunk)) {
        await once(res, "drain", { signal });
      }
    }
  }
  commitHeaders();
  res.end();
}
