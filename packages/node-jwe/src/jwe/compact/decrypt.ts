import type { KeyObject } from "node:crypto";

import {
  JOSEAlgNotAllowed,
  JOSENotSupported,
  JWEInvalid,
} from "../../errors.js";
import {
  type JweEncryptionDescriptor,
  resolveJweAlgorithm,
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
const encoder = new TextEncoder();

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
  flattened: FlattenedJWE;
  parsedProt: CompactJWEHeaderParameters;
  aad: Uint8Array;
  ciphertext: Uint8Array;
  iv: Uint8Array | undefined;
  tag: Uint8Array | undefined;
  encryptedKey: Uint8Array | undefined;
  alg: string;
  encEntry: JweEncryptionDescriptor;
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

  const flattened: FlattenedJWE = {
    ciphertext: ciphertextPart,
    iv: ivPart || undefined,
    protected: protectedPart,
    tag: tagPart || undefined,
    encrypted_key: encryptedKeyPart || undefined,
  };

  const parsedProt = parseJoseHeader(
    protectedPart,
    JWEInvalid,
    "JWE Protected Header is invalid",
  ) as CompactJWEHeaderParameters;
  const aad = encoder.encode(protectedPart);
  const ciphertext = decodeJweMember(ciphertextPart, "ciphertext");
  const iv = ivPart ? decodeJweMember(ivPart, "iv") : undefined;
  const tag = tagPart ? decodeJweMember(tagPart, "tag") : undefined;

  const { alg, enc, encEntry } = validateJweHeaders(
    parsedProt,
    options?.crit,
    false,
  );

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

  const encryptedKey = flattened.encrypted_key
    ? decodeJweMember(flattened.encrypted_key, "encrypted_key")
    : undefined;

  return {
    flattened,
    parsedProt,
    aad,
    ciphertext,
    iv,
    tag,
    encryptedKey,
    alg,
    encEntry,
  };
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
  const {
    flattened,
    parsedProt,
    aad,
    ciphertext,
    iv,
    tag,
    encryptedKey,
    alg,
    encEntry,
  } = parseAndValidateCompactJwe(jwe, options);

  let resolvedInput: unknown = key;
  let usedResolver = false;
  if (typeof key === "function") {
    resolvedInput = key(parsedProt, flattened);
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

  const algEntry = resolveJweAlgorithm(alg);
  const prepared = prepareKeySync(
    alg === "dir" ? encEntry : algEntry,
    resolvedInput,
    "decrypt",
  );

  let cek: KeyObject | Uint8Array;
  try {
    cek = decryptKeyManagementSync(
      alg,
      encEntry,
      prepared.runtime,
      encryptedKey,
      parsedProt,
      options?.maxPBES2Count,
    );
    const cekBits =
      (cek instanceof Uint8Array
        ? cek.byteLength
        : (cek.symmetricKeySize ?? 0)) << 3;
    if (flattened.encrypted_key !== undefined && cekBits !== encEntry.cekBits) {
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

  let plaintext = decryptContentSync(encEntry, cek, ciphertext, iv, tag, aad);
  if (parsedProt.zip === "DEF") {
    plaintext = decompressPlaintext(plaintext, options?.maxDecompressedLength);
  }

  if (usedResolver) {
    return {
      plaintext,
      protectedHeader: parsedProt,
      key: prepared.resolved,
    };
  }
  return {
    plaintext,
    protectedHeader: parsedProt,
  };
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

  const {
    flattened,
    parsedProt,
    aad,
    ciphertext,
    iv,
    tag,
    encryptedKey,
    alg,
    encEntry,
  } = parseAndValidateCompactJwe(jwe, options);

  let resolvedInput: unknown = key;
  let usedResolver = false;
  if (typeof key === "function") {
    resolvedInput = await key(parsedProt, flattened);
    usedResolver = true;
  }

  const algEntry = resolveJweAlgorithm(alg);
  const prepared = prepareKey(
    alg === "dir" ? encEntry : algEntry,
    resolvedInput,
    "decrypt",
  );

  let cek: CryptoKey | KeyObject | Uint8Array;
  try {
    cek = await decryptKeyManagementAsync(
      alg,
      encEntry,
      prepared.runtime,
      encryptedKey,
      parsedProt,
      options?.maxPBES2Count,
    );
    if (
      flattened.encrypted_key !== undefined &&
      cek instanceof Uint8Array &&
      cek.byteLength << 3 !== encEntry.cekBits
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

  let plaintext = await decryptContentAsync(
    encEntry,
    cek,
    ciphertext,
    iv,
    tag,
    aad,
  );
  if (parsedProt.zip === "DEF") {
    plaintext = decompressPlaintext(plaintext, options?.maxDecompressedLength);
  }

  if (usedResolver) {
    return {
      plaintext,
      protectedHeader: parsedProt,
      key: prepared.resolved,
    };
  }
  return {
    plaintext,
    protectedHeader: parsedProt,
  };
}
