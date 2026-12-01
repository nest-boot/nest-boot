const ENCODED_FRAMING_OVERHEAD_BYTES = 1024;

/**
 * Computes the maximum compressed wire byte allowance for a given decoded `maxBytes` ceiling
 * (~0.1% stored-block overhead + 1 KiB framing, exceeding zlib's worst-case `deflateBound`).
 * @param maxBytes - Configured decoded byte limit.
 * @returns Maximum permitted raw wire bytes before decompression.
 */
export function maxEncodedWireBytes(maxBytes: number): number {
  return maxBytes + Math.ceil(maxBytes / 1024) + ENCODED_FRAMING_OVERHEAD_BYTES;
}
