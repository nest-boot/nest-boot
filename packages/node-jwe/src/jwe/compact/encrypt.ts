import { JWEInvalid } from "../../errors.js";
import { resolveJweAlgorithm } from "../../lib/algorithms.js";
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
  JWEKeyManagementHeaderParameters,
  KeyInput,
} from "../../types.js";

const encoder = new TextEncoder();

interface CompactEncryptState {
  plaintext: Uint8Array;
  protectedHeader: CompactJWEHeaderParameters | undefined;
  cek: Uint8Array | undefined;
  iv: Uint8Array | undefined;
  keyManagementParameters: JWEKeyManagementHeaderParameters | undefined;
}

/**
 * Validates common encryption builder state and JOSE headers prior to encryption.
 * @param state - Builder state captured from `CompactEncrypt`.
 * @param options - Optional JWE encryption options.
 * @returns Validated header, `alg`, `enc`, and content encryption descriptor.
 */
function validateEncryptInputs(
  state: CompactEncryptState,
  options?: EncryptOptions,
) {
  if (!state.protectedHeader) {
    throw new JWEInvalid(
      "either setProtectedHeader, setUnprotectedHeader, or sharedUnprotectedHeader must be called before #encrypt()",
    );
  }
  const crit = options !== undefined ? options?.crit : undefined;

  if (state.cek !== undefined && !(state.cek instanceof Uint8Array)) {
    throw new TypeError(
      "JWE Content Encryption Key must be an instance of Uint8Array",
    );
  }
  if (state.iv !== undefined && !(state.iv instanceof Uint8Array)) {
    throw new TypeError(
      "JWE Initialization Vector must be an instance of Uint8Array",
    );
  }
  if (
    state.keyManagementParameters !== undefined &&
    !isPlainObject(state.keyManagementParameters)
  ) {
    throw new TypeError("JWE Key Management Parameters must be an object");
  }

  const checked = validateJweHeaders(state.protectedHeader, crit, true);
  if (state.cek && (checked.alg === "dir" || checked.alg === "ECDH-ES")) {
    throw new TypeError(
      `setContentEncryptionKey cannot be called with JWE "alg" (Algorithm) Header ${checked.alg}`,
    );
  }
  return checked;
}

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
   * Synchronously encrypts the payload and returns the Compact JWE string.
   * @param key - Public key or secret to encrypt the JWE with.
   * @param options - Optional JWE encryption options.
   * @returns Compact JWE string.
   */
  encryptSync(key: KeyInput, options?: EncryptOptions): string {
    const state: CompactEncryptState = {
      plaintext: this.#plaintext,
      protectedHeader: this.#protectedHeader,
      cek: this.#cek,
      iv: this.#iv,
      keyManagementParameters: this.#keyManagementParameters,
    };
    const { header, alg, encEntry } = validateEncryptInputs(state, options);
    const algEntry = resolveJweAlgorithm(alg);
    const prepared = prepareKeySync(
      alg === "dir" ? encEntry : algEntry,
      key,
      "encrypt",
    );
    const [cek, encryptedKey, parameters] = encryptKeyManagementSync(
      alg,
      encEntry,
      prepared.runtime,
      header,
      state.cek,
      state.keyManagementParameters,
    );

    const finalHeader = parameters ? { ...header, ...parameters } : header;
    const protectedEncoded = encodeBase64url(JSON.stringify(finalHeader));
    const aad = encoder.encode(protectedEncoded);
    const payload =
      header.zip === "DEF"
        ? compressPlaintext(state.plaintext)
        : state.plaintext;
    const { ciphertext, tag, iv } = encryptContentSync(
      encEntry,
      payload,
      cek,
      state.iv,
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

    const state: CompactEncryptState = {
      plaintext: this.#plaintext,
      protectedHeader: this.#protectedHeader,
      cek: this.#cek,
      iv: this.#iv,
      keyManagementParameters: this.#keyManagementParameters,
    };
    const { header, alg, encEntry } = validateEncryptInputs(state, options);
    const algEntry = resolveJweAlgorithm(alg);
    const prepared = prepareKey(
      alg === "dir" ? encEntry : algEntry,
      key,
      "encrypt",
    );
    const [cek, encryptedKey, parameters] = await encryptKeyManagementAsync(
      alg,
      encEntry,
      prepared.runtime,
      header,
      state.cek,
      state.keyManagementParameters,
    );

    const finalHeader = parameters ? { ...header, ...parameters } : header;
    const protectedEncoded = encodeBase64url(JSON.stringify(finalHeader));
    const aad = encoder.encode(protectedEncoded);
    const payload =
      header.zip === "DEF"
        ? compressPlaintext(state.plaintext)
        : state.plaintext;
    const { ciphertext, tag, iv } = await encryptContentAsync(
      encEntry,
      payload,
      cek,
      state.iv,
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
