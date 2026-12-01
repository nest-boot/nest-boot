import { createHash } from "node:crypto";

/**
 * Hashes a high-entropy API credential for lookup.
 * @param apiKey - API key whose metadata is being accessed.
 * @returns Base64url-encoded SHA-256 hash of the API key.
 * @internal
 */
export function hashApiKey(apiKey: string): string {
  return createHash("sha256").update(apiKey).digest("base64url");
}
