import { deriveKeySync } from "./derive-key-sync.util.js";

/**
 * Derives a 32-byte key using HKDF-SHA256 under the `"crypt"` / `"crypt:<context>"` `info` domain.
 * @param secret - The input key material (any length)
 * @param context - Optional non-empty domain-separation context
 * @returns A 32-byte (256-bit) derived key suitable for AES-256
 */
export async function deriveKey(
  secret: string,
  context?: string,
): Promise<Uint8Array> {
  return await Promise.resolve(deriveKeySync(secret, context));
}
