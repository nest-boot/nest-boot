import { BadRequestException } from "@nestjs/common";

import { arrayBufferView } from "./array-buffer-view.util.js";

/**
 * Converts iterable upload data into non-empty byte chunks.
 * @yields {Buffer} Each non-empty upload chunk encoded as bytes.
 * @param data - Iterable or async iterable of strings or buffer views.
 * @param encoding - Optional text encoding for string chunks.
 * @param maxBytes - Optional maximum total size of the encoded chunks.
 * @returns Async generator of Buffer chunks.
 */
export async function* uploadChunks(
  data:
    | Iterable<string | NodeJS.ArrayBufferView>
    | AsyncIterable<string | NodeJS.ArrayBufferView>,
  encoding?: BufferEncoding,
  maxBytes?: number,
): AsyncGenerator<Buffer> {
  let size = 0;
  for await (const chunk of data) {
    const bytes =
      typeof chunk === "string" ? Buffer.from(chunk, encoding) : chunk;
    size += bytes.byteLength;
    if (maxBytes !== undefined && size > maxBytes) {
      throw new BadRequestException("File exceeds maximum size");
    }
    if (bytes.byteLength > 0) {
      yield arrayBufferView(bytes);
    }
  }
}
