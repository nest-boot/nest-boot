import { Transform } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

import { BadRequestException } from "@nestjs/common";

/**
 * Resolves an optional decompression stream for the HTTP `Content-Encoding` header.
 * @param contentEncodingHeader - Raw `Content-Encoding` header value, if present.
 * @returns Decompression transform stream, or `undefined` for `identity`/absent encoding.
 */
export function resolveContentDecoder(
  contentEncodingHeader: string | undefined,
): Transform | undefined {
  if (!contentEncodingHeader) {
    return undefined;
  }
  const activeEncodings = contentEncodingHeader
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => Boolean(entry) && entry !== "identity");

  if (activeEncodings.length === 0) {
    return undefined;
  }
  if (activeEncodings.length > 1) {
    throw new BadRequestException("Unsupported external file content encoding");
  }

  switch (activeEncodings[0]) {
    case "gzip":
    case "x-gzip":
      return createGunzip();
    case "deflate":
      return createInflate();
    case "br":
      return createBrotliDecompress();
    default:
      throw new BadRequestException(
        "Unsupported external file content encoding",
      );
  }
}
