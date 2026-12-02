import { arrayBufferView } from "./array-buffer-view.util.js";

/**
 * Converts iterable upload data into non-empty byte chunks.
 * @yields {Buffer} Each non-empty upload chunk encoded as bytes.
 * @param data - Iterable or async iterable of strings or buffer views.
 * @param encoding - Optional text encoding for string chunks.
 * @returns Async generator of Buffer chunks.
 */
export async function* uploadChunks(
  data:
    | Iterable<string | NodeJS.ArrayBufferView>
    | AsyncIterable<string | NodeJS.ArrayBufferView>,
  encoding?: BufferEncoding,
): AsyncGenerator<Buffer> {
  for await (const chunk of data) {
    const buffer =
      typeof chunk === "string"
        ? Buffer.from(chunk, encoding)
        : arrayBufferView(chunk);
    if (buffer.byteLength > 0) {
      yield buffer;
    }
  }
}
