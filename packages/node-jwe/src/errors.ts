/**
 * Stable error codes thrown by `node-jwe` operations (1:1 aligned with `jose`).
 */
export type JOSEErrorCode =
  | "ERR_JOSE_ALG_NOT_ALLOWED"
  | "ERR_JOSE_GENERIC"
  | "ERR_JOSE_NOT_SUPPORTED"
  | "ERR_JWE_DECRYPTION_FAILED"
  | "ERR_JWE_INVALID"
  | "ERR_JWK_INVALID"
  | "ERR_JWKS_NO_MATCHING_KEY";

/**
 * Base error class extended by all JOSE/JWE specific errors.
 */
export class JOSEError extends Error {
  /** Unique error code for this error subclass. */
  static code: JOSEErrorCode | (string & {}) = "ERR_JOSE_GENERIC";

  /** Unique error code carried on the error instance. */
  code: JOSEErrorCode | (string & {}) = "ERR_JOSE_GENERIC";

  /**
   * Creates a new `JOSEError` instance.
   * @param message - Optional human-readable error message.
   * @param options - Optional standard `Error` options.
   * @param options.cause - Optional underlying error cause.
   */
  constructor(message?: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = this.constructor.name;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

/**
 * Error thrown when a JOSE algorithm is not allowed by caller options.
 */
export class JOSEAlgNotAllowed extends JOSEError {
  static override code: JOSEErrorCode | (string & {}) =
    "ERR_JOSE_ALG_NOT_ALLOWED";

  override code: JOSEErrorCode | (string & {}) = "ERR_JOSE_ALG_NOT_ALLOWED";
}

/**
 * Error thrown when a JOSE algorithm or feature is not supported.
 */
export class JOSENotSupported extends JOSEError {
  static override code: JOSEErrorCode | (string & {}) =
    "ERR_JOSE_NOT_SUPPORTED";

  override code: JOSEErrorCode | (string & {}) = "ERR_JOSE_NOT_SUPPORTED";
}

/**
 * Error thrown when JWE ciphertext authentication or key unwrapping fails.
 */
export class JWEDecryptionFailed extends JOSEError {
  static override code: JOSEErrorCode | (string & {}) =
    "ERR_JWE_DECRYPTION_FAILED";

  override code: JOSEErrorCode | (string & {}) = "ERR_JWE_DECRYPTION_FAILED";

  /**
   * Creates a new `JWEDecryptionFailed` error.
   * @param message - Optional message, defaults to `"decryption operation failed"`.
   * @param options - Optional standard `Error` options.
   * @param options.cause - Optional underlying error cause.
   */
  constructor(
    message = "decryption operation failed",
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }
}

/**
 * Error thrown when a JWE structure, header, or encoded member is invalid.
 */
export class JWEInvalid extends JOSEError {
  static override code: JOSEErrorCode | (string & {}) = "ERR_JWE_INVALID";

  override code: JOSEErrorCode | (string & {}) = "ERR_JWE_INVALID";
}

/**
 * Error thrown when a JWK is invalid.
 */
export class JWKInvalid extends JOSEError {
  static override code: JOSEErrorCode | (string & {}) = "ERR_JWK_INVALID";

  override code: JOSEErrorCode | (string & {}) = "ERR_JWK_INVALID";
}

/**
 * Error thrown when no matching key is found in a key set.
 */
export class JWKSNoMatchingKey extends JOSEError {
  static override code: JOSEErrorCode | (string & {}) =
    "ERR_JWKS_NO_MATCHING_KEY";

  override code: JOSEErrorCode | (string & {}) = "ERR_JWKS_NO_MATCHING_KEY";

  /**
   * Creates a new `JWKSNoMatchingKey` error.
   * @param message - Optional message, defaults to `"no applicable key found in the JSON Web Key Set"`.
   * @param options - Optional standard `Error` options.
   * @param options.cause - Optional underlying error cause.
   */
  constructor(
    message = "no applicable key found in the JSON Web Key Set",
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }
}

/**
 * Discriminated union of all specific `JOSEError` subclasses thrown by `node-jwe`.
 */
export type AnyJOSEError =
  | (JOSEAlgNotAllowed & { code: "ERR_JOSE_ALG_NOT_ALLOWED" })
  | (JOSENotSupported & { code: "ERR_JOSE_NOT_SUPPORTED" })
  | (JWEDecryptionFailed & { code: "ERR_JWE_DECRYPTION_FAILED" })
  | (JWEInvalid & { code: "ERR_JWE_INVALID" })
  | (JWKInvalid & { code: "ERR_JWK_INVALID" })
  | (JWKSNoMatchingKey & { code: "ERR_JWKS_NO_MATCHING_KEY" });
