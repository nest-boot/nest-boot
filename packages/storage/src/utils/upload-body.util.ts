import { Readable } from "node:stream";

import type { PutObjectCommandInput } from "@aws-sdk/client-s3";

import type { StorageFileData } from "../types/storage-file-data.type.js";
import { arrayBufferView } from "./array-buffer-view.util.js";
import { uploadChunks } from "./upload-chunks.util.js";

/**
 * Converts supported file data inputs into an S3 `PutObject` body.
 * @param data - String, buffer view, iterable, or async iterable upload data.
 * @param encoding - Optional character encoding for string inputs.
 * @returns Buffer or Readable body accepted by `@aws-sdk/lib-storage`.
 */
export function uploadBody(
  data: StorageFileData,
  encoding?: BufferEncoding,
): PutObjectCommandInput["Body"] {
  if (typeof data === "string") {
    return Buffer.from(data, encoding);
  }
  if (ArrayBuffer.isView(data)) {
    return arrayBufferView(data);
  }
  if (
    data instanceof Readable &&
    !data.readableObjectMode &&
    encoding === undefined
  ) {
    return data;
  }

  return Readable.from(uploadChunks(data, encoding), { objectMode: false });
}
