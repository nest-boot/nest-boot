import { createSecretKey, type KeyObject } from "node:crypto";

import {
  compactDecryptSync,
  CompactEncrypt,
  type CompactJWEHeaderParameters,
  type DecryptOptions,
} from "node-jwe";

import type { CryptOptions } from "../interfaces/crypt-options.interface.js";
import { deriveKeySync } from "../utils/derive-key-sync.util.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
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
 * Uses HKDF-SHA256 to derive a 32-byte key from the secret, then `A256GCMKW` for key management
 * and `A256GCM` for content encryption. Accepts secrets of any length.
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
   * Cached root encryption key object.
   * @internal
   */
  private rootKey?: KeyObject;
  /**
   * Cached context-scoped encryption key objects.
   * @internal
   */
  private readonly contextualKeys = new Map<string, KeyObject>();

  /**
   * Creates a new CryptService instance.
   * @param secret - The secret key to use for encryption/decryption
   */
  constructor(secret: string) {
    this.secret = secret;
  }

  /**
   * Gets or derives the cached 32-byte `KeyObject` synchronously for the root or specified context.
   * @param options - Optional HKDF context configuration
   * @returns Derived 32-byte secret `KeyObject`
   */
  private getDerivedKeySync(options?: CryptOptions): KeyObject {
    const context = options?.context;
    if (context === undefined) {
      return (this.rootKey ??= createSecretKey(deriveKeySync(this.secret)));
    }

    if (typeof context !== "string" || !context.trim()) {
      throw new Error("Crypt context must be a non-empty string.");
    }

    let key = this.contextualKeys.get(context);
    if (!key) {
      key = createSecretKey(deriveKeySync(this.secret, context));
      this.contextualKeys.set(context, key);
    }

    return key;
  }

  /**
   * Synchronously encrypts a string value using JWE with `A256GCMKW` and `A256GCM`.
   * The secret is first derived using HKDF-SHA256.
   * @param value - The plaintext string to encrypt
   * @param options - Optional encryption settings including HKDF context
   * @returns A JWE compact serialization string
   */
  encryptSync(value: string, options?: CryptOptions): string {
    const key = this.getDerivedKeySync(options);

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
   * Synchronously decrypts a JWE compact serialization string.
   * The secret is first derived using HKDF-SHA256.
   * @param value - The JWE string to decrypt
   * @param options - Optional decryption settings including HKDF context
   * @returns The decrypted plaintext string
   */
  decryptSync(value: string, options?: CryptOptions): string {
    const key = this.getDerivedKeySync(options);

    const { plaintext } = compactDecryptSync(value, key, DECRYPT_OPTIONS);

    return decoder.decode(plaintext);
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
