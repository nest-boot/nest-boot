import type { IncomingMessage } from "node:http";
import { type Readable, Transform } from "node:stream";

import { BadRequestException, type HttpException } from "@nestjs/common";

import { abortException } from "./abort-exception.util.js";
import { createByteLimitTransform } from "./create-byte-limit-transform.util.js";
import { maxEncodedWireBytes } from "./max-encoded-wire-bytes.util.js";

/**
 * Pipes an HTTP response (and optional content decoder) through a size- and deadline-bounded
 * Transform stream with native backpressure and premature-close detection.
 * @param response - Upstream HTTP IncomingMessage.
 * @param decoder - Optional zlib decompression stream.
 * @param maxFileSize - Maximum permitted decoded byte count.
 * @param signal - Effective abort signal.
 * @param timeoutError - Deadline timeout exception.
 * @param dispose - Callback releasing the deadline timer and upstream listener.
 * @returns Size-bounded Readable stream.
 */
export function createBoundedStream(
  response: IncomingMessage,
  decoder: Transform | undefined,
  maxFileSize: number,
  signal: AbortSignal,
  timeoutError: HttpException,
  dispose: () => void,
): Readable {
  const limiter = createByteLimitTransform(maxFileSize);
  const wireLimiter = decoder
    ? createByteLimitTransform(maxEncodedWireBytes(maxFileSize))
    : undefined;
  // Keep an error listener attached from stream creation through async upload handoff
  // so `limiter.destroy(error)` sets `limiter.errored` without crashing Node.
  limiter.on("error", () => undefined);

  const failStream = (error?: unknown) => {
    if (!limiter.destroyed) {
      const mapped =
        error instanceof BadRequestException
          ? error
          : signal.aborted
            ? abortException(
                signal,
                timeoutError,
                "External file download aborted",
              )
            : new BadRequestException("External file download aborted");
      limiter.destroy(mapped);
    }
  };

  if (wireLimiter) {
    wireLimiter.on("error", (error) => {
      failStream(error);
    });
  }
  if (decoder) {
    decoder.on("error", () => {
      failStream(
        new BadRequestException("Invalid external file content encoding"),
      );
    });
  }

  const onAbort = () => {
    const error = abortException(
      signal,
      timeoutError,
      "External file download aborted",
    );
    response.destroy(error);
    wireLimiter?.destroy(error);
    decoder?.destroy(error);
    limiter.destroy(error);
  };
  if (signal.aborted) {
    onAbort();
    dispose();
    return limiter;
  }
  signal.addEventListener("abort", onAbort, { once: true });

  limiter.once("close", () => {
    signal.removeEventListener("abort", onAbort);
    dispose();
    if (decoder && !decoder.destroyed) {
      decoder.destroy();
    }
    if (wireLimiter && !wireLimiter.destroyed) {
      wireLimiter.destroy();
    }
    if (!response.destroyed) {
      response.destroy();
    }
  });

  response.once("error", (error) => {
    failStream(error);
  });
  response.once("close", () => {
    if (!response.complete) {
      failStream();
    }
  });

  if (wireLimiter && decoder) {
    response.pipe(wireLimiter).pipe(decoder).pipe(limiter);
  } else {
    response.pipe(limiter);
  }

  return limiter;
}
