/**
 * Creates a `Buffer` view restricted to the input view's exact byte slice.
 * @param data - TypedArray or DataView slice.
 * @returns Buffer covering `[byteOffset, byteOffset + byteLength)`.
 */
export function arrayBufferView(data: NodeJS.ArrayBufferView): Buffer {
  return Buffer.from(
    new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
  );
}
