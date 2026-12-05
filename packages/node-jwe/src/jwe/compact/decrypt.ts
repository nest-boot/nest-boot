import type { KeyObject } from "node:crypto";

import {
  JOSEAlgNotAllowed,
  JOSENotSupported,
  JWEInvalid,
} from "../../errors.js";
import {
  isCekTransport,
  type JweAlgorithmDescriptor,
  type JweEncryptionDescriptor,
  resolveJweAlgorithm,
  resolveJweEncryption,
  tryResolveJweAlgorithm,
} from "../../lib/algorithms.js";
import { decodeJweMember, parseJoseHeader } from "../../lib/base64url.js";
import {
  decryptContentAsync,
  decryptContentSync,
} from "../../lib/content-encryption.js";
import { decompressPlaintext } from "../../lib/deflate.js";
import {
  validateAlgorithmOption,
  validateJweHeaders,
} from "../../lib/headers.js";
import {
  decryptKeyManagementAsync,
  decryptKeyManagementSync,
} from "../../lib/key-management.js";
import {
  isCryptoKey,
  isNonExtractableCryptoKey,
  prepareKey,
  prepareKeySync,
} from "../../lib/keys.js";
import { randomBytesSync } from "../../lib/random.js";
import type {
  CompactDecryptResult,
  CompactJWEHeaderParameters,
  DecryptOptions,
  FlattenedJWE,
  GetKeyFunction,
  JWK,
  KeyInput,
  ResolvedKey,
} from "../../types.js";

const decoder = new TextDecoder();
const EMPTY_BYTES = new Uint8Array(0);

/**
 * Dynamic key resolution callback accepted by asynchronous `compactDecrypt`.
 */
export type CompactDecryptGetKey<
  KeyType extends CryptoKey | KeyObject | Uint8Array =
    | CryptoKey
    | KeyObject
    | Uint8Array,
> = GetKeyFunction<
  CompactJWEHeaderParameters,
  FlattenedJWE,
  KeyType | KeyObject | JWK
>;

/**
 * Synchronous dynamic key resolution callback accepted by `compactDecryptSync`.
 */
export type CompactDecryptSyncGetKey<
  KeyType extends CryptoKey | KeyObject | Uint8Array =
    | CryptoKey
    | KeyObject
    | Uint8Array,
> = (
  protectedHeader: CompactJWEHeaderParameters,
  token: FlattenedJWE,
) => KeyType | KeyObject | JWK;

interface ParsedCompactJwe {
  protectedPart: string;
  encryptedKeyPart: string;
  ivPart: string;
  ciphertextPart: string;
  tagPart: string;
  parsedProt: CompactJWEHeaderParameters;
  aad: Uint8Array;
  ciphertext: Uint8Array;
  iv: Uint8Array | undefined;
  tag: Uint8Array | undefined;
  hasEncryptedKey: boolean;
  encryptedKey: Uint8Array;
  alg: string;
  selected: JweAlgorithmDescriptor | undefined;
  encEntry: JweEncryptionDescriptor;
}

/**
 * Lazily materializes a `FlattenedJWE` token object for dynamic `getKey` resolvers.
 * @param parsed - Parsed Compact JWE segments.
 * @returns `FlattenedJWE` token representation.
 */
function toFlattenedJwe(parsed: ParsedCompactJwe): FlattenedJWE {
  return {
    ciphertext: parsed.ciphertextPart,
    iv: parsed.ivPart || undefined,
    protected: parsed.protectedPart,
    tag: parsed.tagPart || undefined,
    encrypted_key: parsed.encryptedKeyPart || undefined,
  };
}

/**
 * Parses and validates the structural, header, and allowlist invariants of a Compact JWE.
 * @param jwe - Candidate Compact JWE string or UTF-8 byte array.
 * @param options - Optional decryption allowlists and `"crit"` rules.
 * @returns Parsed Compact JWE components ready for key unwrapping.
 */
function parseAndValidateCompactJwe(
  jwe: unknown,
  options?: DecryptOptions,
): ParsedCompactJwe {
  const allowedAlgs = options
    ? validateAlgorithmOption(
        "keyManagementAlgorithms",
        options.keyManagementAlgorithms,
      )
    : undefined;
  const allowedEncs = options
    ? validateAlgorithmOption(
        "contentEncryptionAlgorithms",
        options.contentEncryptionAlgorithms,
      )
    : undefined;

  let rawJwe = jwe;
  if (rawJwe instanceof Uint8Array) {
    rawJwe = decoder.decode(rawJwe);
  }
  if (typeof rawJwe !== "string") {
    throw new JWEInvalid("Compact JWE must be a string or Uint8Array");
  }

  const parts = rawJwe.split(".");
  if (parts.length !== 5) {
    throw new JWEInvalid("Invalid Compact JWE");
  }
  const [protectedPart, encryptedKeyPart, ivPart, ciphertextPart, tagPart] =
    parts;

  const parsedProt = parseJoseHeader(
    protectedPart,
    JWEInvalid,
    "JWE Protected Header is invalid",
  ) as CompactJWEHeaderParameters;
  const aad = Buffer.from(protectedPart, "ascii");
  const ciphertext = decodeJweMember(ciphertextPart, "ciphertext");
  const iv = ivPart ? decodeJweMember(ivPart, "iv") : undefined;
  const tag = tagPart ? decodeJweMember(tagPart, "tag") : undefined;

  const { alg, enc } = validateJweHeaders(parsedProt, options?.crit, false);

  if (
    (allowedAlgs && !allowedAlgs.has(alg)) ||
    (!allowedAlgs && alg.startsWith("PBES2"))
  ) {
    throw new JOSEAlgNotAllowed(
      '"alg" (Algorithm) Header Parameter value not allowed',
    );
  }
  if (allowedEncs && !allowedEncs.has(enc)) {
    throw new JOSEAlgNotAllowed(
      '"enc" (Encryption Algorithm) Header Parameter value not allowed',
    );
  }

  const encEntry = resolveJweEncryption(enc);
  const selected = tryResolveJweAlgorithm(alg);
  const cekTransport = selected !== undefined && isCekTransport(selected);
  const hasEncryptedKey = encryptedKeyPart.length > 0;

  let encryptedKey: Uint8Array = EMPTY_BYTES;
  if (hasEncryptedKey) {
    try {
      encryptedKey = decodeJweMember(encryptedKeyPart, "encrypted_key");
    } catch (error) {
      if (!cekTransport) {
        throw error;
      }
    }
  }

  return {
    protectedPart,
    encryptedKeyPart,
    ivPart,
    ciphertextPart,
    tagPart,
    parsedProt,
    aad,
    ciphertext,
    iv,
    tag,
    hasEncryptedKey,
    encryptedKey,
    alg,
    selected,
    encEntry,
  };
}

/**
 * Applies optional DEFLATE decompression and formats the final decryption result.
 * @param decrypted - Authenticated decrypted bytes.
 * @param parsedProt - Parsed JWE Protected Header.
 * @param resolvedKey - Prepared resolved key when a dynamic `getKey` function was used.
 * @param usedResolver - Whether a dynamic `getKey` function was invoked.
 * @param options - Optional decryption limits.
 * @returns Final `CompactDecryptResult` (with `key` when `usedResolver` is `true`).
 */
function finishDecryptResult(
  decrypted: Uint8Array,
  parsedProt: CompactJWEHeaderParameters,
  resolvedKey: CryptoKey | KeyObject | Uint8Array,
  usedResolver: boolean,
  options?: DecryptOptions,
): CompactDecryptResult & Partial<ResolvedKey> {
  const plaintext =
    parsedProt.zip === "DEF"
      ? decompressPlaintext(decrypted, options?.maxDecompressedLength)
      : decrypted;
  return usedResolver
    ? { plaintext, protectedHeader: parsedProt, key: resolvedKey }
    : { plaintext, protectedHeader: parsedProt };
}

/**
 * Executes synchronous key unwrapping, Bleichenbacher fallback, AEAD decryption, and decompression
 * for an already-parsed Compact JWE and prepared synchronous key.
 * @param parsed - Validated Compact JWE components.
 * @param algEntry - Resolved JWE key management descriptor.
 * @param runtimeKey - Prepared `Uint8Array` or `KeyObject` key.
 * @param resolvedKey - Value to expose on `result.key` when `usedResolver` is `true`.
 * @param usedResolver - Whether a dynamic `getKey` function was used.
 * @param options - Optional decryption options.
 * @returns Decrypted plaintext, protected header, and optional resolved key.
 */
function decryptParsedSync(
  parsed: ParsedCompactJwe,
  algEntry: JweAlgorithmDescriptor,
  runtimeKey: KeyObject | Uint8Array,
  resolvedKey: CryptoKey | KeyObject | Uint8Array,
  usedResolver: boolean,
  options?: DecryptOptions,
): CompactDecryptResult & Partial<ResolvedKey> {
  const {
    parsedProt,
    aad,
    ciphertext,
    iv,
    tag,
    hasEncryptedKey,
    encryptedKey,
    encEntry,
  } = parsed;

  let cek: KeyObject | Uint8Array;
  try {
    cek = decryptKeyManagementSync(
      algEntry,
      encEntry,
      runtimeKey,
      encryptedKey,
      hasEncryptedKey,
      parsedProt,
      options?.maxPBES2Count,
    );
    if (
      isCekTransport(algEntry) &&
      (cek as Uint8Array).byteLength << 3 !== encEntry.cekBits
    ) {
      cek = randomBytesSync(encEntry.cekBits >> 3);
    }
  } catch (error) {
    if (
      error instanceof TypeError ||
      error instanceof JWEInvalid ||
      error instanceof JOSENotSupported
    ) {
      throw error;
    }
    cek = randomBytesSync(encEntry.cekBits >> 3);
  }

  const decrypted = decryptContentSync(encEntry, cek, ciphertext, iv, tag, aad);
  return finishDecryptResult(
    decrypted,
    parsedProt,
    resolvedKey,
    usedResolver,
    options,
  );
}

/**
 * Synchronously decrypts a Compact JWE string or UTF-8 byte array.
 * @param jwe - Compact JWE token.
 * @param key - Private key, secret, or synchronous key resolution callback.
 * @param options - Optional JWE decryption allowlists and limits.
 * @returns Decrypted plaintext bytes and authenticated JWE Protected Header.
 */
export function compactDecryptSync(
  jwe: string | Uint8Array,
  key: KeyInput,
  options?: DecryptOptions,
): CompactDecryptResult;
export function compactDecryptSync<
  KeyType extends CryptoKey | KeyObject | Uint8Array =
    | CryptoKey
    | KeyObject
    | Uint8Array,
>(
  jwe: string | Uint8Array,
  getKey: CompactDecryptSyncGetKey<KeyType>,
  options?: DecryptOptions,
): CompactDecryptResult & ResolvedKey<KeyType>;
export function compactDecryptSync(
  jwe: string | Uint8Array,
  key: KeyInput | CompactDecryptSyncGetKey,
  options?: DecryptOptions,
): CompactDecryptResult & Partial<ResolvedKey>;
export function compactDecryptSync(
  jwe: string | Uint8Array,
  key: KeyInput | CompactDecryptSyncGetKey,
  options?: DecryptOptions,
): CompactDecryptResult & Partial<ResolvedKey> {
  const parsed = parseAndValidateCompactJwe(jwe, options);

  let resolvedInput: unknown = key;
  let usedResolver = false;
  if (typeof key === "function") {
    resolvedInput = key(parsed.parsedProt, toFlattenedJwe(parsed));
    if (
      typeof resolvedInput === "object" &&
      resolvedInput !== null &&
      "then" in resolvedInput &&
      typeof (resolvedInput as { then?: unknown }).then === "function"
    ) {
      throw new TypeError(
        "compactDecryptSync key resolver must not return a Promise; use compactDecrypt instead",
      );
    }
    usedResolver = true;
  }

  const algEntry = parsed.selected ?? resolveJweAlgorithm(parsed.alg);
  const prepared = prepareKeySync(
    algEntry.family === "dir" ? parsed.encEntry : algEntry,
    resolvedInput,
    "decrypt",
  );

  return decryptParsedSync(
    parsed,
    algEntry,
    prepared.runtime,
    prepared.resolved,
    usedResolver,
    options,
  );
}

/**
 * Asynchronously decrypts a Compact JWE string or UTF-8 byte array.
 * @param jwe - Compact JWE token.
 * @param key - Private key, secret, or dynamic key resolution callback.
 * @param options - Optional JWE decryption allowlists and limits.
 * @returns Resolved decrypted plaintext bytes and authenticated JWE Protected Header.
 */
export function compactDecrypt(
  jwe: string | Uint8Array,
  key: KeyInput,
  options?: DecryptOptions,
): Promise<CompactDecryptResult>;
export function compactDecrypt<
  KeyType extends CryptoKey | KeyObject | Uint8Array =
    | CryptoKey
    | KeyObject
    | Uint8Array,
>(
  jwe: string | Uint8Array,
  getKey: CompactDecryptGetKey<KeyType>,
  options?: DecryptOptions,
): Promise<CompactDecryptResult & ResolvedKey<KeyType>>;
export function compactDecrypt(
  jwe: string | Uint8Array,
  key: KeyInput | CompactDecryptGetKey,
  options?: DecryptOptions,
): Promise<CompactDecryptResult & Partial<ResolvedKey>>;
export async function compactDecrypt(
  jwe: string | Uint8Array,
  key: KeyInput | CompactDecryptGetKey,
  options?: DecryptOptions,
): Promise<CompactDecryptResult & Partial<ResolvedKey>> {
  if (typeof key !== "function" && !isNonExtractableCryptoKey(key)) {
    return compactDecryptSync(jwe, key, options);
  }

  const parsed = parseAndValidateCompactJwe(jwe, options);

  let resolvedInput: unknown = key;
  let usedResolver = false;
  if (typeof key === "function") {
    resolvedInput = await key(parsed.parsedProt, toFlattenedJwe(parsed));
    usedResolver = true;
  }

  const algEntry = parsed.selected ?? resolveJweAlgorithm(parsed.alg);
  const prepared = prepareKey(
    algEntry.family === "dir" ? parsed.encEntry : algEntry,
    resolvedInput,
    "decrypt",
  );

  if (!isCryptoKey(prepared.runtime)) {
    return decryptParsedSync(
      parsed,
      algEntry,
      prepared.runtime,
      prepared.resolved,
      usedResolver,
      options,
    );
  }

  const {
    parsedProt,
    aad,
    ciphertext,
    iv,
    tag,
    hasEncryptedKey,
    encryptedKey,
    encEntry,
  } = parsed;
  let cek: CryptoKey | Uint8Array;
  try {
    cek = await decryptKeyManagementAsync(
      algEntry,
      encEntry,
      prepared.runtime,
      encryptedKey,
      hasEncryptedKey,
      parsedProt,
      options?.maxPBES2Count,
    );
    if (
      isCekTransport(algEntry) &&
      (cek as Uint8Array).byteLength << 3 !== encEntry.cekBits
    ) {
      cek = randomBytesSync(encEntry.cekBits >> 3);
    }
  } catch (error) {
    if (
      error instanceof TypeError ||
      error instanceof JWEInvalid ||
      error instanceof JOSENotSupported
    ) {
      throw error;
    }
    cek = randomBytesSync(encEntry.cekBits >> 3);
  }

  const decrypted = await decryptContentAsync(
    encEntry,
    cek,
    ciphertext,
    iv,
    tag,
    aad,
  );
  return finishDecryptResult(
    decrypted,
    parsedProt,
    prepared.resolved,
    usedResolver,
    options,
  );
}
