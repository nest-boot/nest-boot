import { hkdfSync } from "node:crypto";

const encoder = new TextEncoder();
const emptySalt = new Uint8Array(0);

/**
 * Synchronously derives a 32-byte key using HKDF-SHA256 via `node:crypto`.
 * @param secret - The input key material (any length)
 * @param context - Optional HKDF domain-separation context (`info` parameter)
 * @returns A 32-byte (256-bit) derived key suitable for AES-256
 */
export function deriveKeySync(secret: string, context = ""): Uint8Array {
  return new Uint8Array(
    hkdfSync(
      "sha256",
      encoder.encode(secret),
      emptySalt,
      encoder.encode(context),
      32,
    ),
  );
}
