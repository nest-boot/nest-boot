import { deriveKeySync } from "./derive-key-sync.util.js";

/**
 * Derives a 32-byte key using HKDF-SHA256.
 * @param secret - The input key material (any length)
 * @param context - Optional HKDF domain-separation context (`info` parameter)
 * @returns A 32-byte (256-bit) derived key suitable for AES-256
 */
export async function deriveKey(
  secret: string,
  context = "",
): Promise<Uint8Array> {
  return await Promise.resolve(deriveKeySync(secret, context));
}
