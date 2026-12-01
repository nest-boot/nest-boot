import { Readable } from "node:stream";

import { BadRequestException } from "@nestjs/common";

import { arrayBufferView } from "./array-buffer-view.util.js";
import { asError } from "./as-error.util.js";
import { noopStreamErrorListener } from "./noop-stream-error-listener.util.js";

/**
 * Peeks the first non-empty byte chunk from a stream and puts it back via `unshift`,
 * rejecting with `BadRequestException` if the stream ends empty.
 * @param stream - Readable stream to inspect.
 * @returns The same readable stream positioned at its first byte.
 */
export async function ensureNonEmptyStream(
  stream: Readable,
): Promise<Readable> {
  if (stream.errored) {
    throw asError(stream.errored);
  }
  if (stream.destroyed) {
    throw new BadRequestException("External file download aborted");
  }

  return await new Promise<Readable>((resolve, reject) => {
    const cleanup = () => {
      stream.off("readable", onReadable);
      stream.off("end", onEnd);
      stream.off("error", onError);
      stream.off("close", onClose);
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const onEnd = () => {
      cleanup();
      reject(new BadRequestException("External file must not be empty"));
    };
    const onClose = () => {
      cleanup();
      reject(new BadRequestException("External file download aborted"));
    };
    const onReadable = () => {
      let chunk: unknown = stream.read();
      while (chunk !== null) {
        const buf = Buffer.isBuffer(chunk)
          ? chunk
          : typeof chunk === "string"
            ? Buffer.from(chunk)
            : arrayBufferView(chunk as NodeJS.ArrayBufferView);
        if (buf.byteLength > 0) {
          if (stream.listenerCount("error") <= 1) {
            // Keep an error listener registered across the async handoff to Upload
            // so buffered stream errors stay on `stream.errored` without crashing Node.
            stream.on("error", noopStreamErrorListener);
          }
          cleanup();
          stream.unshift(buf);
          resolve(stream);
          return;
        }
        chunk = stream.read();
      }
      if (stream.readableEnded) {
        onEnd();
      }
    };

    stream.on("readable", onReadable);
    stream.once("end", onEnd);
    stream.once("error", onError);
    stream.once("close", onClose);
    onReadable();
  });
}
