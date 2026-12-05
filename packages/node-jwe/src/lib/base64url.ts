import { JWEInvalid } from "../errors.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const strictDecoder = new TextDecoder("utf-8", { fatal: true });
const invalidBase64Message =
  "The input to be decoded is not correctly encoded.";

/**
 * Checks whether a value is a plain JSON object (`[object Object]`).
 * @param value - Candidate value to check.
 * @returns `true` if `value` is a plain object.
 */
export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.prototype.toString.call(value) === "[object Object]"
  );
}

/**
 * Encodes a UTF-8 string or `Uint8Array` into unpadded Base64URL.
 * @param input - UTF-8 string or raw bytes.
 * @returns Unpadded Base64URL string.
 */
export function encodeBase64url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? encoder.encode(input) : input;
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString(
    "base64url",
  );
}

/**
 * Strictly decodes a Base64URL string or its UTF-8 byte representation.
 * Rejects `+`, `/`, malformed padding, and non-Base64URL characters.
 * @param input - Base64URL string or UTF-8 bytes.
 * @returns Decoded byte array.
 */
export function decodeBase64url(input: Uint8Array | string): Uint8Array {
  const raw = input instanceof Uint8Array ? decoder.decode(input) : input;
  if (typeof raw !== "string" || raw.includes("+") || raw.includes("/")) {
    throw new TypeError(invalidBase64Message);
  }
  const normalized = raw.replaceAll("-", "+").replaceAll("_", "/");
  try {
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch (cause) {
    throw new TypeError(invalidBase64Message, { cause });
  }
}

/**
 * Decodes a Base64URL JWE member or throws `JWEInvalid` with a member-specific message.
 * @param value - Base64URL string for a JWE member.
 * @param label - Member label used in diagnostics.
 * @returns Decoded byte array.
 */
export function decodeJweMember(value: string, label: string): Uint8Array {
  try {
    return decodeBase64url(value);
  } catch {
    throw new JWEInvalid(`Failed to base64url decode the ${label}`);
  }
}

/**
 * Base64URL-decodes, strictly UTF-8-decodes, and JSON-parses a JOSE header object.
 * @param encoded - Base64URL-encoded JOSE header string.
 * @param ErrorClass - Error constructor to throw on failure.
 * @param message - Diagnostic message passed to `ErrorClass`.
 * @returns Parsed plain JSON header object.
 */
export function parseJoseHeader(
  encoded: string,
  ErrorClass: new (message: string) => Error,
  message: string,
): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(strictDecoder.decode(decodeBase64url(encoded)));
  } catch {
    throw new ErrorClass(message);
  }
  if (!isPlainObject(parsed)) {
    throw new ErrorClass(message);
  }
  return parsed;
}
