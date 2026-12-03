import { timingSafeEqual } from "node:crypto";

/**
 * Compares two digest strings in constant time.
 * @param left - Stored metadata token digest.
 * @param right - Presented query string digest.
 * @returns True when both strings are identical.
 */
export function tokensEqual(left: string, right: string): boolean {
  const leftBuf = Buffer.from(left, "utf8");
  const rightBuf = Buffer.from(right, "utf8");
  return (
    leftBuf.byteLength === rightBuf.byteLength &&
    timingSafeEqual(leftBuf, rightBuf)
  );
}
