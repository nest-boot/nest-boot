import { Transform } from "node:stream";

import { BadRequestException } from "@nestjs/common";

/**
 * Creates a Transform stream that aborts with `BadRequestException` once cumulative bytes exceed `maxBytes`.
 * @param maxBytes - Maximum permitted byte count.
 * @returns Byte-counting Transform stream.
 */
export function createByteLimitTransform(maxBytes: number): Transform {
  let received = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      received += chunk.byteLength;
      if (received > maxBytes) {
        callback(new BadRequestException("External file exceeds maximum size"));
        return;
      }
      callback(null, chunk);
    },
  });
}
