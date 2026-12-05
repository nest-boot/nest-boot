import { JWEInvalid } from "../../errors.js";
import {
  isCekTransport,
  type JweAlgorithmDescriptor,
  type JweEncryptionDescriptor,
  resolveJweAlgorithm,
  resolveJweEncryption,
} from "../../lib/algorithms.js";
import { encodeBase64url, isPlainObject } from "../../lib/base64url.js";
import {
  encryptContentAsync,
  encryptContentSync,
} from "../../lib/content-encryption.js";
import { compressPlaintext } from "../../lib/deflate.js";
import { validateJweHeaders } from "../../lib/headers.js";
import {
  encryptKeyManagementAsync,
  encryptKeyManagementSync,
} from "../../lib/key-management.js";
import {
  isNonExtractableCryptoKey,
  prepareKey,
  prepareKeySync,
} from "../../lib/keys.js";
import type {
  CompactJWEHeaderParameters,
  EncryptOptions,
  JWEHeaderParameters,
  JWEKeyManagementHeaderParameters,
  KeyInput,
} from "../../types.js";

/**
 * Joins the five encoded Compact JWE segments with period delimiters.
 * @param protectedEncoded - Base64URL-encoded JWE Protected Header.
 * @param encryptedKey - Raw JWE Encrypted Key bytes when present.
 * @param iv - Raw JWE Initialization Vector bytes.
 * @param ciphertext - Raw JWE Ciphertext bytes.
 * @param tag - Raw JWE Authentication Tag bytes.
 * @returns Five-part Compact JWE string.
 */
function serializeCompactJwe(
  protectedEncoded: string,
  encryptedKey: Uint8Array | undefined,
  iv: Uint8Array,
  ciphertext: Uint8Array,
  tag: Uint8Array,
): string {
  return [
    protectedEncoded,
    encryptedKey ? encodeBase64url(encryptedKey) : "",
    encodeBase64url(iv),
    encodeBase64url(ciphertext),
    encodeBase64url(tag),
  ].join(".");
}

/**
 * Builds and encrypts RFC 7516 Compact JWE tokens asynchronously or synchronously.
 */
export class CompactEncrypt {
  #plaintext: Uint8Array;
  #protectedHeader: CompactJWEHeaderParameters | undefined;
  #cek: Uint8Array | undefined;
  #iv: Uint8Array | undefined;
  #keyManagementParameters: JWEKeyManagementHeaderParameters | undefined;

  /**
   * Creates a new `CompactEncrypt` builder for the given binary plaintext.
   * @param plaintext - Binary representation of the plaintext to encrypt.
   */
  constructor(plaintext: Uint8Array) {
    if (!(plaintext instanceof Uint8Array)) {
      throw new TypeError("plaintext must be an instance of Uint8Array");
    }
    this.#plaintext = plaintext;
  }

  /**
   * Sets an explicit Content Encryption Key (intended for deterministic test vectors).
   * @param cek - JWE Content Encryption Key bytes.
   * @returns This `CompactEncrypt` builder.
   */
  setContentEncryptionKey(cek: Uint8Array): this {
    if (this.#cek !== undefined) {
      throw new TypeError("setContentEncryptionKey can only be called once");
    }
    this.#cek = cek;
    return this;
  }

  /**
   * Sets an explicit Initialization Vector (intended for deterministic test vectors).
   * @param iv - JWE Initialization Vector bytes.
   * @returns This `CompactEncrypt` builder.
   */
  setInitializationVector(iv: Uint8Array): this {
    if (this.#iv !== undefined) {
      throw new TypeError("setInitializationVector can only be called once");
    }
    this.#iv = iv;
    return this;
  }

  /**
   * Sets the JWE Protected Header on this `CompactEncrypt` builder.
   * @param protectedHeader - JWE Protected Header parameters (`alg`, `enc`, etc.).
   * @returns This `CompactEncrypt` builder.
   */
  setProtectedHeader(protectedHeader: CompactJWEHeaderParameters): this {
    if (this.#protectedHeader !== undefined) {
      throw new TypeError("setProtectedHeader can only be called once");
    }
    this.#protectedHeader = protectedHeader;
    return this;
  }

  /**
   * Sets JWE Key Management parameters (`apu`, `apv`, `p2c`, `p2s`, `iv`, `epk`).
   * @param parameters - Key management input parameters.
   * @returns This `CompactEncrypt` builder.
   */
  setKeyManagementParameters(
    parameters: JWEKeyManagementHeaderParameters,
  ): this {
    if (this.#keyManagementParameters !== undefined) {
      throw new TypeError("setKeyManagementParameters can only be called once");
    }
    this.#keyManagementParameters = parameters;
    return this;
  }

  /**
   * Validates builder state, JOSE headers, and algorithm descriptors prior to encryption.
   * @param options - Optional JWE encryption options.
   * @returns Normalized header, pre-serialized header JSON, and algorithm descriptors.
   */
  #prepare(options?: EncryptOptions): {
    header: CompactJWEHeaderParameters;
    serializedHeader: string;
    algEntry: JweAlgorithmDescriptor;
    encEntry: JweEncryptionDescriptor;
  } {
    if (!this.#protectedHeader) {
      throw new JWEInvalid(
        "either setProtectedHeader, setUnprotectedHeader, or sharedUnprotectedHeader must be called before #encrypt()",
      );
    }
    const crit = options !== undefined ? options.crit : undefined;

    if (this.#cek !== undefined && !(this.#cek instanceof Uint8Array)) {
      throw new TypeError(
        "JWE Content Encryption Key must be an instance of Uint8Array",
      );
    }
    if (this.#iv !== undefined && !(this.#iv instanceof Uint8Array)) {
      throw new TypeError(
        "JWE Initialization Vector must be an instance of Uint8Array",
      );
    }
    if (
      this.#keyManagementParameters !== undefined &&
      !isPlainObject(this.#keyManagementParameters)
    ) {
      throw new TypeError("JWE Key Management Parameters must be an object");
    }

    const { header, serializedHeader, alg, enc } = validateJweHeaders(
      this.#protectedHeader,
      crit,
      true,
    );
    const encEntry = resolveJweEncryption(enc);
    const algEntry = resolveJweAlgorithm(alg);
    if (this.#cek !== undefined && !isCekTransport(algEntry)) {
      throw new TypeError(
        `setContentEncryptionKey cannot be called with JWE "alg" (Algorithm) Header ${alg}`,
      );
    }
    return {
      header,
      serializedHeader,
      algEntry,
      encEntry,
    };
  }

  /**
   * Encodes the final JWE Protected Header, AAD bytes, and optional DEFLATE-compressed payload.
   * @param header - Normalized JWE Protected Header.
   * @param serializedHeader - Pre-serialized JSON for `header` when no key management parameters are added.
   * @param parameters - Additional key management header parameters when produced.
   * @returns Encoded protected header, AAD bytes, and payload ready for AEAD encryption.
   */
  #prepareContentInput(
    header: CompactJWEHeaderParameters,
    serializedHeader: string,
    parameters: JWEHeaderParameters | undefined,
  ): {
    protectedEncoded: string;
    aad: Uint8Array;
    payload: Uint8Array;
  } {
    const headerJson = parameters
      ? JSON.stringify({ ...header, ...parameters })
      : serializedHeader;
    const protectedEncoded = encodeBase64url(headerJson);
    const aad = Buffer.from(protectedEncoded, "ascii");
    const payload =
      header.zip === "DEF"
        ? compressPlaintext(this.#plaintext)
        : this.#plaintext;
    return { protectedEncoded, aad, payload };
  }

  /**
   * Synchronously encrypts the payload and returns the Compact JWE string.
   * @param key - Public key or secret to encrypt the JWE with.
   * @param options - Optional JWE encryption options.
   * @returns Compact JWE string.
   */
  encryptSync(key: KeyInput, options?: EncryptOptions): string {
    const { header, serializedHeader, algEntry, encEntry } =
      this.#prepare(options);
    const prepared = prepareKeySync(
      algEntry.family === "dir" ? encEntry : algEntry,
      key,
      "encrypt",
    );
    const [cek, encryptedKey, parameters] = encryptKeyManagementSync(
      algEntry,
      encEntry,
      prepared.runtime,
      header,
      this.#cek,
      this.#keyManagementParameters,
    );
    const { protectedEncoded, aad, payload } = this.#prepareContentInput(
      header,
      serializedHeader,
      parameters,
    );
    const { ciphertext, tag, iv } = encryptContentSync(
      encEntry,
      payload,
      cek,
      this.#iv,
      aad,
    );

    return serializeCompactJwe(
      protectedEncoded,
      encryptedKey,
      iv,
      ciphertext,
      tag,
    );
  }

  /**
   * Asynchronously encrypts the payload and resolves to the Compact JWE string.
   * @param key - Public key or secret to encrypt the JWE with.
   * @param options - Optional JWE encryption options.
   * @returns Resolved Compact JWE string.
   */
  async encrypt(key: KeyInput, options?: EncryptOptions): Promise<string> {
    if (
      !isNonExtractableCryptoKey(key) &&
      !isNonExtractableCryptoKey(this.#keyManagementParameters?.epk)
    ) {
      return this.encryptSync(key, options);
    }

    const { header, serializedHeader, algEntry, encEntry } =
      this.#prepare(options);
    const prepared = prepareKey(
      algEntry.family === "dir" ? encEntry : algEntry,
      key,
      "encrypt",
    );
    const [cek, encryptedKey, parameters] = await encryptKeyManagementAsync(
      algEntry,
      encEntry,
      prepared.runtime,
      header,
      this.#cek,
      this.#keyManagementParameters,
    );
    const { protectedEncoded, aad, payload } = this.#prepareContentInput(
      header,
      serializedHeader,
      parameters,
    );
    const { ciphertext, tag, iv } = await encryptContentAsync(
      encEntry,
      payload,
      cek,
      this.#iv,
      aad,
    );

    return serializeCompactJwe(
      protectedEncoded,
      encryptedKey,
      iv,
      ciphertext,
      tag,
    );
  }
}
