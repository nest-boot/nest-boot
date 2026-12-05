import { createSecretKey, hkdfSync, type KeyObject } from "node:crypto";

import {
  compactDecryptSync,
  CompactEncrypt,
  type CompactJWEHeaderParameters,
  type DecryptOptions,
  errors,
} from "node-jwe";

import type { CryptOptions } from "../interfaces/crypt-options.interface.js";
import { deriveKeySync } from "../utils/derive-key-sync.util.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const emptySalt = new Uint8Array(0);
const PROTECTED_HEADER: CompactJWEHeaderParameters = Object.freeze({
  alg: "A256GCMKW",
  enc: "A256GCM",
});
const DECRYPT_OPTIONS: DecryptOptions = {
  keyManagementAlgorithms: ["A256GCMKW"],
  contentEncryptionAlgorithms: ["A256GCM"],
};

/**
 * Service that provides synchronous and asynchronous encryption and decryption using Compact JWE.
 *
 * Uses HKDF-SHA256 under the `"crypt"` / `"crypt:<context>"` `info` domain to derive a 32-byte key
 * on demand without retaining derived subkeys in memory, then `A256GCMKW` for key management and
 * `A256GCM` for content encryption. Accepts secrets of any length.
 * @example
 * ```typescript
 * import { CryptService } from '@nest-boot/crypt';
 *
 * // Initialize at application startup for static usage
 * CryptService.init(process.env.CRYPT_SECRET);
 *
 * // Use static synchronous or asynchronous methods
 * const encrypted = CryptService.encryptSync(data, { context: 'user:ssn' });
 * const decrypted = CryptService.decryptSync(encrypted, { context: 'user:ssn' });
 * ```
 */
export class CryptService {
  /**
   * Singleton instance.
   * @internal
   */
  private static _instance?: CryptService;

  /**
   * Gets the static CryptService instance.
   * @throws {Error} if CryptService has not been initialized via `init()`
   * @returns The CryptService instance
   */
  static get instance(): CryptService {
    if (!this._instance) {
      throw new Error("CryptService not initialized");
    }

    return this._instance;
  }

  /**
   * Initializes the static CryptService instance with the given secret.
   * Call this method at application startup to configure the default secret.
   * @param secret - The secret key to use for encryption/decryption
   * @example
   * ```typescript
   * // In your application bootstrap
   * CryptService.init(process.env.CRYPT_SECRET);
   * ```
   */
  static init(secret: string): void {
    this._instance = new CryptService(secret);
  }

  /**
   * Asynchronously encrypts a string value using the static instance.
   * @param value - The plaintext string to encrypt
   * @param options - Optional encryption settings including HKDF context
   * @returns A JWE compact serialization string
   * @throws {Error} if CryptService has not been initialized via `init()` or context is empty
   */
  static encrypt(value: string, options?: CryptOptions): Promise<string> {
    return this.instance.encrypt(value, options);
  }

  /**
   * Synchronously encrypts a string value using the static instance.
   * @param value - The plaintext string to encrypt
   * @param options - Optional encryption settings including HKDF context
   * @returns A JWE compact serialization string
   * @throws {Error} if CryptService has not been initialized via `init()` or context is empty
   */
  static encryptSync(value: string, options?: CryptOptions): string {
    return this.instance.encryptSync(value, options);
  }

  /**
   * Asynchronously decrypts a JWE string using the static instance.
   * @param value - The JWE compact serialization string to decrypt
   * @param options - Optional decryption settings including HKDF context
   * @returns The decrypted plaintext string
   * @throws {Error} if CryptService has not been initialized via `init()` or context is empty
   */
  static decrypt(value: string, options?: CryptOptions): Promise<string> {
    return this.instance.decrypt(value, options);
  }

  /**
   * Synchronously decrypts a JWE string using the static instance.
   * @param value - The JWE compact serialization string to decrypt
   * @param options - Optional decryption settings including HKDF context
   * @returns The decrypted plaintext string
   * @throws {Error} if CryptService has not been initialized via `init()` or context is empty
   */
  static decryptSync(value: string, options?: CryptOptions): string {
    return this.instance.decryptSync(value, options);
  }

  /**
   * Secret key used for encryption.
   * @internal
   */
  private readonly secret: string;

  /**
   * Creates a new CryptService instance.
   * @param secret - The secret key to use for encryption/decryption
   */
  constructor(secret: string) {
    this.secret = secret;
  }

  /**
   * Validates an optional HKDF context and derives a transient 32-byte secret `KeyObject`.
   * @param options - Optional HKDF context configuration
   * @returns Validated context and derived 32-byte secret `KeyObject`
   */
  private deriveSecretKeySync(options?: CryptOptions): {
    context: string | undefined;
    key: KeyObject;
  } {
    const context = options?.context;
    if (
      context !== undefined &&
      (typeof context !== "string" || !context.trim())
    ) {
      throw new Error("Crypt context must be a non-empty string.");
    }

    return {
      context,
      key: createSecretKey(deriveKeySync(this.secret, context)),
    };
  }

  /**
   * Derives the legacy pre-namespace v8.0 HKDF key (`info = context ?? ""`) for backward-compatible decryption.
   * @param context - Validated optional HKDF context
   * @returns Legacy 32-byte secret `KeyObject`
   */
  private deriveLegacySecretKeySync(context: string | undefined): KeyObject {
    return createSecretKey(
      new Uint8Array(
        hkdfSync(
          "sha256",
          encoder.encode(this.secret),
          emptySalt,
          encoder.encode(context ?? ""),
          32,
        ),
      ),
    );
  }

  /**
   * Synchronously encrypts a string value using JWE with `A256GCMKW` and `A256GCM`.
   * The secret is first derived using HKDF-SHA256.
   * @param value - The plaintext string to encrypt
   * @param options - Optional encryption settings including HKDF context
   * @returns A JWE compact serialization string
   */
  encryptSync(value: string, options?: CryptOptions): string {
    const { key } = this.deriveSecretKeySync(options);

    return new CompactEncrypt(encoder.encode(value))
      .setProtectedHeader(PROTECTED_HEADER)
      .encryptSync(key);
  }

  /**
   * Asynchronously encrypts a string value using JWE with `A256GCMKW` and `A256GCM`.
   * The secret is first derived using HKDF-SHA256.
   * @param value - The plaintext string to encrypt
   * @param options - Optional encryption settings including HKDF context
   * @returns A JWE compact serialization string
   */
  async encrypt(value: string, options?: CryptOptions): Promise<string> {
    return await Promise.resolve(this.encryptSync(value, options));
  }

  /**
   * Synchronously decrypts a JWE compact serialization string, falling back to legacy v8.0
   * unprefixed HKDF `info` within the same context when authenticating existing ciphertexts.
   * @param value - The JWE string to decrypt
   * @param options - Optional decryption settings including HKDF context
   * @returns The decrypted plaintext string
   */
  decryptSync(value: string, options?: CryptOptions): string {
    const { context, key } = this.deriveSecretKeySync(options);

    try {
      const { plaintext } = compactDecryptSync(value, key, DECRYPT_OPTIONS);
      return decoder.decode(plaintext);
    } catch (error) {
      if (!(error instanceof errors.JWEDecryptionFailed)) {
        throw error;
      }
      const legacyKey = this.deriveLegacySecretKeySync(context);
      const { plaintext } = compactDecryptSync(
        value,
        legacyKey,
        DECRYPT_OPTIONS,
      );
      return decoder.decode(plaintext);
    }
  }

  /**
   * Asynchronously decrypts a JWE compact serialization string.
   * The secret is first derived using HKDF-SHA256.
   * @param value - The JWE string to decrypt
   * @param options - Optional decryption settings including HKDF context
   * @returns The decrypted plaintext string
   */
  async decrypt(value: string, options?: CryptOptions): Promise<string> {
    return await Promise.resolve(this.decryptSync(value, options));
  }
}
