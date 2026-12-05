import { parseJoseHeader } from "../lib/base64url.js";
import type { ProtectedHeaderParameters } from "../types.js";

/**
 * Decodes the Protected Header of a Compact or JSON-serialized JWE/JWS token without decrypting it.
 * @param token - Compact token string or JSON serialization object containing `protected`.
 * @returns Parsed JOSE Protected Header object.
 */
export function decodeProtectedHeader(
  token: string | object,
): ProtectedHeaderParameters {
  let protectedB64u: unknown;
  if (typeof token === "string") {
    const parts = token.split(".");
    if (parts.length === 3 || parts.length === 5) {
      [protectedB64u] = parts;
    }
  } else if (typeof token === "object" && token !== null) {
    if ("protected" in token) {
      protectedB64u = (token as { protected?: unknown }).protected;
    } else {
      throw new TypeError("Token does not contain a Protected Header");
    }
  }

  const invalid = "Invalid Token or Protected Header formatting";
  if (typeof protectedB64u !== "string" || !protectedB64u) {
    throw new TypeError(invalid);
  }
  return parseJoseHeader(protectedB64u, TypeError, invalid);
}
