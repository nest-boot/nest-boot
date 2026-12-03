import { Readable } from "node:stream";

import { BadRequestException } from "@nestjs/common";

import type { FileData } from "../types/file-data.type.js";
import { arrayBufferView } from "./array-buffer-view.util.js";
import { uploadChunks } from "./upload-chunks.util.js";

/**
 * Converts supported file data inputs into an S3 `PutObject` body.
 * @param data - String, buffer view, iterable, or async iterable upload data.
 * @param encoding - Optional character encoding for string inputs.
 * @param maxBytes - Optional byte limit for server-provided data.
 * @returns Buffer or Readable body accepted by `@aws-sdk/lib-storage`.
 */
export function uploadBody(
  data: FileData,
  encoding?: BufferEncoding,
  maxBytes?: number,
): Buffer | Readable {
  if (typeof data === "string") {
    data = Buffer.from(data, encoding);
  }
  if (ArrayBuffer.isView(data)) {
    if (maxBytes !== undefined && data.byteLength > maxBytes) {
      throw new BadRequestException("File exceeds maximum size");
    }
    return Buffer.isBuffer(data) ? data : arrayBufferView(data);
  }
  if (
    data instanceof Readable &&
    !data.readableObjectMode &&
    encoding === undefined &&
    maxBytes === undefined
  ) {
    return data;
  }

  return Readable.from(uploadChunks(data, encoding, maxBytes), {
    objectMode: false,
  });
}
