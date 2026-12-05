import { deflateRawSync, inflateRawSync } from "node:zlib";

import { JOSENotSupported, JWEInvalid } from "../errors.js";

/**
 * Compresses JWE plaintext using raw DEFLATE (`"zip": "DEF"`).
 * @param plaintext - Uncompressed plaintext bytes.
 * @returns Raw DEFLATE-compressed bytes.
 */
export function compressPlaintext(plaintext: Uint8Array): Uint8Array {
  try {
    return new Uint8Array(deflateRawSync(plaintext));
  } catch (cause) {
    throw new JWEInvalid("Failed to compress plaintext", { cause });
  }
}

/**
 * Decompresses raw DEFLATE JWE plaintext with decompression-bomb protection.
 * @param compressed - Compressed plaintext bytes.
 * @param maxDecompressedLength - Maximum allowed decompressed byte length (defaults to `250000`).
 * @returns Decompressed plaintext bytes.
 */
export function decompressPlaintext(
  compressed: Uint8Array,
  maxDecompressedLength?: number,
): Uint8Array {
  const limit = maxDecompressedLength ?? 250_000;
  if (limit === 0) {
    throw new JOSENotSupported(
      'JWE "zip" (Compression Algorithm) Header Parameter is not supported.',
    );
  }
  if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 1)) {
    throw new TypeError(
      "maxDecompressedLength must be 0, a positive safe integer, or Infinity",
    );
  }
  try {
    const output =
      limit === Infinity
        ? inflateRawSync(compressed)
        : inflateRawSync(compressed, { maxOutputLength: limit });
    return new Uint8Array(output);
  } catch (cause) {
    if (
      typeof cause === "object" &&
      cause !== null &&
      "code" in cause &&
      cause.code === "ERR_BUFFER_TOO_LARGE"
    ) {
      throw new JWEInvalid(
        "Decompressed plaintext exceeded the configured limit",
      );
    }
    throw new JWEInvalid("Failed to decompress plaintext", { cause });
  }
}
