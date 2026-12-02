import { createHash } from "node:crypto";

/**
 * Computes a SHA-256 hex digest of the signed `resourceUrl` query string.
 * @param search - Raw `URL.search` string including leading `?`.
 * @returns Hex-encoded SHA-256 digest.
 */
export function hashTemporaryResourceQuery(search: string): string {
  return createHash("sha256").update(search).digest("hex");
}
