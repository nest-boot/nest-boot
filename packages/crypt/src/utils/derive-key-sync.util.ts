import { hkdfSync } from "node:crypto";

const encoder = new TextEncoder();
const emptySalt = new Uint8Array(0);
const ROOT_HKDF_INFO = "crypt";

/**
 * Synchronously derives a 32-byte key using HKDF-SHA256 via `node:crypto`.
 * Uses `"crypt"` as the default HKDF `info` domain and `"crypt:<context>"` when `context` is provided.
 * @param secret - The input key material (any length)
 * @param context - Optional non-empty domain-separation context
 * @returns A 32-byte (256-bit) derived key suitable for AES-256
 */
export function deriveKeySync(secret: string, context?: string): Uint8Array {
  const info =
    context !== undefined && context !== ""
      ? `${ROOT_HKDF_INFO}:${context}`
      : ROOT_HKDF_INFO;

  return new Uint8Array(
    hkdfSync(
      "sha256",
      encoder.encode(secret),
      emptySalt,
      encoder.encode(info),
      32,
    ),
  );
}
