import { type BinaryLike, hkdfSync } from "node:crypto";

const EMPTY_SALT = new Uint8Array(0);
const ROOT_HKDF_INFO = "hash";

/**
 * Derives a 32-byte pepper using HKDF-SHA256 via `node:crypto`.
 * Uses `"hash"` as the default HKDF `info` domain and `"hash:<context>"` when `context` is provided.
 * @param secret - Input key material (UTF-8 string or raw bytes of any length)
 * @param context - Optional non-empty domain-separation context
 * @returns A 32-byte (256-bit) derived `Buffer` suitable for Argon2's `secret` pepper option
 * @throws {Error} If `context` is an empty or whitespace-only string
 */
export function deriveKey(secret: BinaryLike, context?: string): Buffer {
  if (
    context !== undefined &&
    (typeof context !== "string" || !context.trim())
  ) {
    throw new Error("Hash context must be a non-empty string.");
  }

  const info =
    context !== undefined ? `${ROOT_HKDF_INFO}:${context}` : ROOT_HKDF_INFO;

  return Buffer.from(hkdfSync("sha256", secret, EMPTY_SALT, info, 32));
}
