import { JWEInvalid } from "../errors.js";

const strictDecoder = new TextDecoder("utf-8", { fatal: true });
const invalidBase64Message =
  "The input to be decoded is not correctly encoded.";
const UNPADDED_BASE64URL_RE = /^[A-Za-z0-9\-_]*$/;
const PADDED_BASE64URL_RE = /^[A-Za-z0-9\-_]*={0,2}$/;
const ASCII_WHITESPACE_RE = /[\t\n\f\r ]+/g;

/**
 * Checks whether a value is a plain JSON object (`Object.prototype` or `null` prototype).
 * @param value - Candidate value to check.
 * @returns `true` if `value` is a plain object.
 */
export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  if (
    typeof value !== "object" ||
    value === null ||
    Object.prototype.toString.call(value) !== "[object Object]"
  ) {
    return false;
  }
  const proto = Object.getPrototypeOf(value) as object | null;
  return proto === null || Object.getPrototypeOf(proto) === null;
}

/**
 * Encodes a UTF-8 string or `Uint8Array` into unpadded Base64URL.
 * @param input - UTF-8 string or raw bytes.
 * @returns Unpadded Base64URL string.
 */
export function encodeBase64url(input: Uint8Array | string): string {
  if (typeof input === "string") {
    return Buffer.from(input, "utf8").toString("base64url");
  }
  return Buffer.from(input.buffer, input.byteOffset, input.byteLength).toString(
    "base64url",
  );
}

/**
 * Strictly decodes a Base64URL string into a `Uint8Array`.
 * Rejects `+`, `/`, malformed padding, and non-Base64URL characters.
 * @param input - Base64URL string.
 * @returns Decoded byte array.
 */
export function decodeBase64url(input: string): Uint8Array {
  let cleaned = input;
  if (cleaned.length % 4 === 1 || !UNPADDED_BASE64URL_RE.test(cleaned)) {
    cleaned = cleaned.replace(ASCII_WHITESPACE_RE, "");
    if (
      cleaned.length % 4 === 1 ||
      !PADDED_BASE64URL_RE.test(cleaned) ||
      (cleaned.includes("=") && cleaned.length % 4 !== 0)
    ) {
      throw new TypeError(invalidBase64Message);
    }
  }
  return Buffer.from(cleaned, "base64url");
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
