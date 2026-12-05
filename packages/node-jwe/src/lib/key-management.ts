import {
  constants,
  createCipheriv,
  createDecipheriv,
  createHash,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  type JsonWebKey as NodeJsonWebKey,
  type KeyObject,
  pbkdf2Sync,
  privateDecrypt,
  publicEncrypt,
} from "node:crypto";

import {
  JOSENotSupported,
  JWEDecryptionFailed,
  JWEInvalid,
} from "../errors.js";
import type {
  JWEHeaderParameters,
  JWEKeyManagementHeaderParameters,
} from "../types.js";
import {
  type JweAlgorithmDescriptor,
  type JweEncryptionDescriptor,
  resolveJweEncryption,
} from "./algorithms.js";
import {
  decodeJweMember,
  encodeBase64url,
  isPlainObject,
} from "./base64url.js";
import {
  checkCekLength,
  decryptContentSync,
  encryptContentSync,
} from "./content-encryption.js";
import {
  isCryptoKey,
  isNonExtractableCryptoKey,
  prepareKey,
  prepareKeySync,
} from "./keys.js";
import { randomBytesSync } from "./random.js";

const EMPTY_BYTES = new Uint8Array(0);
const AES_KW_IV = Buffer.alloc(8, 0xa6);
const PRIVATE_JWK_MEMBERS = [
  "d",
  "k",
  "p",
  "q",
  "dp",
  "dq",
  "qi",
  "oth",
  "priv",
] as const;

const NIST_CURVE_MAP: Record<string, string> = {
  prime256v1: "P-256",
  secp384r1: "P-384",
  secp521r1: "P-521",
};

/**
 * Writes an unsigned 32-bit big-endian integer into `buf` at `offset`.
 * @param buf - Target byte buffer.
 * @param offset - Starting byte offset.
 * @param value - Unsigned 32-bit integer value.
 */
function writeUInt32BE(buf: Uint8Array, offset: number, value: number): void {
  buf[offset] = (value >>> 24) & 0xff;
  buf[offset + 1] = (value >>> 16) & 0xff;
  buf[offset + 2] = (value >>> 8) & 0xff;
  buf[offset + 3] = value & 0xff;
}

/**
 * Derives keying material using NIST SP 800-56A Concat KDF with SHA-256 (RFC 7518 §4.6.2).
 * @param sharedSecret - ECDH shared secret `Z`.
 * @param keyDataLenBits - Desired derived key length in bits.
 * @param algorithmId - `AlgorithmID` string (`enc` for `ECDH-ES`, `alg` for `ECDH-ES+A*KW`).
 * @param apu - Optional `PartyUInfo` bytes.
 * @param apv - Optional `PartyVInfo` bytes.
 * @returns Derived key bytes.
 */
function concatKdfSync(
  sharedSecret: Uint8Array,
  keyDataLenBits: number,
  algorithmId: string,
  apu: Uint8Array = EMPTY_BYTES,
  apv: Uint8Array = EMPTY_BYTES,
): Uint8Array {
  const algBytes = Buffer.from(algorithmId, "utf8");
  const totalInputLen =
    4 +
    sharedSecret.byteLength +
    4 +
    algBytes.byteLength +
    4 +
    apu.byteLength +
    4 +
    apv.byteLength +
    4;
  const input = new Uint8Array(totalInputLen);
  let offset = 4;
  input.set(sharedSecret, offset);
  offset += sharedSecret.byteLength;
  writeUInt32BE(input, offset, algBytes.byteLength);
  offset += 4;
  input.set(algBytes, offset);
  offset += algBytes.byteLength;
  writeUInt32BE(input, offset, apu.byteLength);
  offset += 4;
  input.set(apu, offset);
  offset += apu.byteLength;
  writeUInt32BE(input, offset, apv.byteLength);
  offset += 4;
  input.set(apv, offset);
  offset += apv.byteLength;
  writeUInt32BE(input, offset, keyDataLenBits);

  const dkLen = keyDataLenBits >> 3;
  const reps = Math.ceil(dkLen / 32);
  const out = new Uint8Array(reps * 32);
  for (let i = 1; i <= reps; i++) {
    writeUInt32BE(input, 0, i);
    out.set(createHash("sha256").update(input).digest(), (i - 1) * 32);
  }
  return out.subarray(0, dkLen);
}

/**
 * Wraps or unwraps keying material using RFC 3394 AES Key Wrap (`id-aes*-wrap`).
 * @param mode - `"wrap"` for encryption or `"unwrap"` for decryption.
 * @param kwBits - Key Encryption Key bit length (`128`, `192`, or `256`).
 * @param kek - Key Encryption Key (`Uint8Array` or secret `KeyObject`).
 * @param data - Raw CEK bytes (when wrapping) or wrapped key bytes (when unwrapping).
 * @returns Wrapped or unwrapped key bytes.
 */
function runAesKwSync(
  mode: "wrap" | "unwrap",
  kwBits: 128 | 192 | 256,
  kek: KeyObject | Uint8Array,
  data: Uint8Array,
): Uint8Array {
  const kekBytes =
    kek instanceof Uint8Array ? kek.byteLength : Number(kek.symmetricKeySize);
  if (kekBytes !== kwBits >> 3) {
    throw new JWEInvalid(
      `Invalid Key Encryption Key length. Expected ${kwBits} bits, got ${kekBytes << 3} bits`,
    );
  }
  const cipherName =
    kwBits === 128
      ? "id-aes128-wrap"
      : kwBits === 192
        ? "id-aes192-wrap"
        : "id-aes256-wrap";
  const stream =
    mode === "wrap"
      ? createCipheriv(cipherName, kek, AES_KW_IV)
      : createDecipheriv(cipherName, kek, AES_KW_IV);
  const out = stream.update(data);
  stream.final();
  return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
}

/**
 * Validates an explicit CEK or generates a random CEK matching `enc.cekBits`.
 * @param enc - Content encryption descriptor.
 * @param providedCek - Optional caller-supplied Content Encryption Key.
 * @returns Validated or generated CEK bytes.
 */
function makeCek(
  enc: JweEncryptionDescriptor,
  providedCek?: Uint8Array,
): Uint8Array {
  if (providedCek !== undefined) {
    checkCekLength(providedCek, enc.cekBits);
    return providedCek;
  }
  return randomBytesSync(enc.cekBits >> 3);
}

/**
 * Validates PBES2 `p2s` / `p2c` parameters and constructs the RFC 7518 §4.8.1.1 formatted salt (`UTF8(Alg) || 0x00 || Salt Input`).
 * @param alg - PBES2 algorithm identifier.
 * @param p2s - PBES2 Salt Input bytes.
 * @param p2c - PBES2 iteration count.
 * @returns Formatted PBKDF2 salt bytes.
 */
function buildPbes2Salt(alg: string, p2s: Uint8Array, p2c: number): Uint8Array {
  if (!(p2s instanceof Uint8Array) || p2s.byteLength < 8) {
    throw new JWEInvalid("PBES2 Salt Input must be 8 or more octets");
  }
  if (!Number.isSafeInteger(p2c) || Math.sign(p2c) !== 1) {
    throw new JWEInvalid("PBES2 Count Input must be a positive integer");
  }
  const algBytes = Buffer.from(alg, "utf8");
  const salt = new Uint8Array(algBytes.byteLength + 1 + p2s.byteLength);
  salt.set(algBytes, 0);
  salt[algBytes.byteLength] = 0;
  salt.set(p2s, algBytes.byteLength + 1);
  return salt;
}

/**
 * Resolves PBES2 encryption parameters (`p2c`, `p2s`, and formatted salt).
 * @param alg - PBES2 algorithm identifier.
 * @param providedParameters - Caller-supplied key management parameters.
 * @returns Iteration count, raw salt input, and formatted PBKDF2 salt.
 */
function resolvePbes2EncryptParams(
  alg: string,
  providedParameters: JWEKeyManagementHeaderParameters,
): { p2c: number; p2s: Uint8Array; salt: Uint8Array } {
  const p2c = providedParameters.p2c ?? 2048;
  const p2s = providedParameters.p2s ?? randomBytesSync(16);
  return { p2c, p2s, salt: buildPbes2Salt(alg, p2s, p2c) };
}

/**
 * Validates and extracts PBES2 `"p2c"` and `"p2s"` JOSE header fields during decryption.
 * @param alg - PBES2 algorithm identifier.
 * @param joseHeader - Parsed JOSE header object.
 * @param maxPBES2Count - Optional maximum PBES2 iteration count (defaults to `10000`).
 * @returns Validated iteration count and formatted PBKDF2 salt bytes.
 */
function parsePbes2Header(
  alg: string,
  joseHeader: JWEHeaderParameters,
  maxPBES2Count?: number,
): { p2c: number; salt: Uint8Array } {
  if (typeof joseHeader.p2c !== "number") {
    throw new JWEInvalid('JOSE Header "p2c" (PBES2 Count) missing or invalid');
  }
  if (
    maxPBES2Count !== undefined &&
    maxPBES2Count !== Infinity &&
    (!Number.isSafeInteger(maxPBES2Count) || maxPBES2Count < 1)
  ) {
    throw new TypeError(
      "maxPBES2Count must be a positive safe integer or Infinity",
    );
  }
  const p2cLimit = maxPBES2Count ?? 10_000;
  if (joseHeader.p2c > p2cLimit) {
    throw new JWEInvalid(
      'JOSE Header "p2c" (PBES2 Count) out is of acceptable bounds',
    );
  }
  if (typeof joseHeader.p2s !== "string") {
    throw new JWEInvalid('JOSE Header "p2s" (PBES2 Salt) missing or invalid');
  }
  const p2s = decodeJweMember(joseHeader.p2s, "p2s");
  return {
    p2c: joseHeader.p2c,
    salt: buildPbes2Salt(alg, p2s, joseHeader.p2c),
  };
}

/**
 * Validates and Base64URL-decodes AES-GCMKW `"iv"` and `"tag"` JOSE header fields.
 * @param joseHeader - Parsed JOSE header object.
 * @returns Validated 12-byte IV and 16-byte authentication tag.
 */
function parseGcmKwHeader(joseHeader: JWEHeaderParameters): {
  iv: Uint8Array;
  tag: Uint8Array;
} {
  if (typeof joseHeader.iv !== "string") {
    throw new JWEInvalid(
      'JOSE Header "iv" (Initialization Vector) missing or invalid',
    );
  }
  if (typeof joseHeader.tag !== "string") {
    throw new JWEInvalid(
      'JOSE Header "tag" (Authentication Tag) missing or invalid',
    );
  }
  const iv = decodeJweMember(joseHeader.iv, "iv");
  const tag = decodeJweMember(joseHeader.tag, "tag");
  if (iv.byteLength !== 12) {
    throw new JWEInvalid("Invalid Initialization Vector length");
  }
  if (tag.byteLength !== 16) {
    throw new JWEInvalid("Invalid Authentication Tag length");
  }
  return { iv, tag };
}

/**
 * Parses and Base64URL-decodes an optional `"apu"` or `"apv"` JOSE header parameter.
 * @param joseHeader - JOSE header object to inspect.
 * @param name - Party info header parameter name (`"apu"` or `"apv"`).
 * @returns Decoded party info bytes or `undefined` when absent.
 */
function partyInfo(
  joseHeader: JWEHeaderParameters,
  name: "apu" | "apv",
): Uint8Array | undefined {
  const value = joseHeader[name];
  if (value !== undefined) {
    if (typeof value !== "string") {
      throw new JWEInvalid(
        `JOSE Header "${name}" (Agreement Party${name === "apu" ? "U" : "V"}Info) invalid`,
      );
    }
    return decodeJweMember(value, name);
  }
  return undefined;
}

/**
 * Ensures ECDH `"apu"` and `"apv"` values are distinct when both are present.
 * @param apu - Decoded `PartyUInfo` bytes when present.
 * @param apv - Decoded `PartyVInfo` bytes when present.
 */
function checkPartyInfo(
  apu: Uint8Array | undefined,
  apv: Uint8Array | undefined,
): void {
  if (
    apu !== undefined &&
    apv !== undefined &&
    Buffer.compare(apu, apv) === 0
  ) {
    throw new JWEInvalid('JOSE Header "apu" and "apv" values must be distinct');
  }
}

/**
 * Validates and resolves ECDH `"apu"` and `"apv"` inputs during encryption.
 * @param joseHeader - Normalized JOSE header object.
 * @param providedParameters - Caller-supplied key management parameters.
 * @returns Effective `apu` / `apv` bytes and caller-provided `providedApu` / `providedApv`.
 */
function resolveEncryptPartyInfo(
  joseHeader: JWEHeaderParameters,
  providedParameters: JWEKeyManagementHeaderParameters,
): {
  apu: Uint8Array | undefined;
  apv: Uint8Array | undefined;
  providedApu: Uint8Array | undefined;
  providedApv: Uint8Array | undefined;
} {
  const { apu: providedApu, apv: providedApv } = providedParameters;
  if (providedApu !== undefined && !(providedApu instanceof Uint8Array)) {
    throw new TypeError('"apu" must be an instance of Uint8Array');
  }
  if (providedApv !== undefined && !(providedApv instanceof Uint8Array)) {
    throw new TypeError('"apv" must be an instance of Uint8Array');
  }
  const apu = providedApu ?? partyInfo(joseHeader, "apu");
  const apv = providedApv ?? partyInfo(joseHeader, "apv");
  checkPartyInfo(apu, apv);
  return { apu, apv, providedApu, providedApv };
}

/**
 * Completes ECDH-ES / ECDH-ES+A*KW key derivation, header parameter assembly, and optional AES-KW wrapping.
 * @param entry - ECDH algorithm descriptor.
 * @param enc - Content encryption descriptor.
 * @param sharedZ - Raw ECDH shared secret `Z`.
 * @param pubJwk - Exported ephemeral public JWK fields.
 * @param pubJwk.kty - Ephemeral public key `"kty"`.
 * @param pubJwk.crv - Ephemeral public key `"crv"`.
 * @param pubJwk.x - Ephemeral public key `"x"` coordinate.
 * @param pubJwk.y - Ephemeral public key `"y"` coordinate when `kty === "EC"`.
 * @param apu - Effective `PartyUInfo` bytes.
 * @param apv - Effective `PartyVInfo` bytes.
 * @param providedApu - Explicit `apu` parameter to emit into header when supplied.
 * @param providedApv - Explicit `apv` parameter to emit into header when supplied.
 * @param cek - Pre-validated CEK bytes when `entry.kwBits !== undefined`.
 * @returns Tuple of `[cek, encryptedKey, parameters]`.
 */
function finishEcdhEncrypt(
  entry: Extract<JweAlgorithmDescriptor, { family: "ECDH" }>,
  enc: JweEncryptionDescriptor,
  sharedZ: Uint8Array,
  pubJwk: { kty?: string; crv?: string; x?: string; y?: string },
  apu: Uint8Array | undefined,
  apv: Uint8Array | undefined,
  providedApu: Uint8Array | undefined,
  providedApv: Uint8Array | undefined,
  cek: Uint8Array,
): [
  cek: Uint8Array,
  encryptedKey: Uint8Array | undefined,
  parameters: JWEHeaderParameters,
] {
  const kdfAlg = entry.kwBits === undefined ? enc.alg : entry.alg;
  const kdfBits = entry.kwBits ?? enc.cekBits;
  const derived = concatKdfSync(sharedZ, kdfBits, kdfAlg, apu, apv);

  const epk: Record<string, unknown> = {
    x: pubJwk.x,
    crv: pubJwk.crv,
    kty: pubJwk.kty,
  };
  if (pubJwk.kty === "EC") {
    epk.y = pubJwk.y;
  }
  const parameters: JWEHeaderParameters = { epk };
  if (providedApu !== undefined) {
    parameters.apu = encodeBase64url(providedApu);
  }
  if (providedApv !== undefined) {
    parameters.apv = encodeBase64url(providedApv);
  }
  if (entry.kwBits === undefined) {
    return [derived, undefined, parameters];
  }
  return [cek, runAesKwSync("wrap", entry.kwBits, derived, cek), parameters];
}

/**
 * Completes ECDH-ES / ECDH-ES+A*KW key derivation and optional AES-KW unwrapping during decryption.
 * @param entry - ECDH algorithm descriptor.
 * @param enc - Content encryption descriptor.
 * @param sharedZ - Raw ECDH shared secret `Z`.
 * @param apu - Decoded `PartyUInfo` bytes when present.
 * @param apv - Decoded `PartyVInfo` bytes when present.
 * @param encryptedKey - Wrapped CEK bytes when `entry.kwBits !== undefined`.
 * @returns Unwrapped or directly derived Content Encryption Key bytes.
 */
function finishEcdhDecrypt(
  entry: Extract<JweAlgorithmDescriptor, { family: "ECDH" }>,
  enc: JweEncryptionDescriptor,
  sharedZ: Uint8Array,
  apu: Uint8Array | undefined,
  apv: Uint8Array | undefined,
  encryptedKey: Uint8Array,
): Uint8Array {
  const kdfAlg = entry.kwBits === undefined ? enc.alg : entry.alg;
  const kdfBits = entry.kwBits ?? enc.cekBits;
  const derived = concatKdfSync(sharedZ, kdfBits, kdfAlg, apu, apv);
  if (entry.kwBits === undefined) {
    return derived;
  }
  return runAesKwSync("unwrap", entry.kwBits, derived, encryptedKey);
}

/**
 * Computes the WebCrypto `deriveBits` bit length for an ECDH or X25519 key algorithm.
 * @param algorithm - WebCrypto `KeyAlgorithm` of the ECDH key.
 * @returns Shared secret `Z` length in bits (`256`, `384`, or `528`).
 */
function ecdhZBits(algorithm: KeyAlgorithm): number {
  return algorithm.name === "X25519"
    ? 256
    : Math.ceil(
        Number.parseInt(
          (algorithm as EcKeyAlgorithm).namedCurve.slice(-3),
          10,
        ) / 8,
      ) << 3;
}

/**
 * Converts a validated ECDH/X25519 `KeyObject` into a WebCrypto `CryptoKey`.
 * @param ko - Validated asymmetric `KeyObject` (`ec` or `x25519`).
 * @param usages - WebCrypto usages to attach.
 * @returns Converted extractable `CryptoKey`.
 */
function ecdhKeyObjectToCryptoKey(
  ko: KeyObject,
  usages: KeyUsage[],
): CryptoKey {
  const algorithm =
    ko.asymmetricKeyType === "x25519"
      ? { name: "X25519" }
      : {
          name: "ECDH",
          namedCurve:
            NIST_CURVE_MAP[String(ko.asymmetricKeyDetails?.namedCurve)],
        };
  return ko.toCryptoKey(algorithm, true, usages) as unknown as CryptoKey;
}

/**
 * Validates and imports the ECDH-ES `"epk"` JWK alongside `"apu"` and `"apv"` JOSE header fields.
 * Strips JWK metadata (`alg`, `use`, `key_ops`, `ext`) prior to import so `"ext": false` on public `epk` succeeds.
 * @param joseHeader - Parsed JOSE header object.
 * @returns Imported public `KeyObject` and decoded `apu` / `apv` byte arrays.
 */
function importEpkPublicKey(joseHeader: JWEHeaderParameters): {
  epkPublicKey: KeyObject;
  apu: Uint8Array | undefined;
  apv: Uint8Array | undefined;
} {
  const { epk } = joseHeader;
  if (
    !isPlainObject(epk) ||
    PRIVATE_JWK_MEMBERS.some((member) => Object.hasOwn(epk, member))
  ) {
    throw new JWEInvalid(
      'JOSE Header "epk" (Ephemeral Public Key) missing or invalid',
    );
  }
  if (
    (epk.kty !== "EC" && epk.kty !== "OKP") ||
    (epk.kty === "OKP" && epk.crv !== "X25519")
  ) {
    throw new JOSENotSupported(
      'Invalid or unsupported JWK "alg" (Algorithm) Parameter value',
    );
  }
  if (
    epk.kty === "EC" &&
    epk.crv !== "P-256" &&
    epk.crv !== "P-384" &&
    epk.crv !== "P-521"
  ) {
    throw new JOSENotSupported(
      "ECDH with the provided key is not allowed or not supported by your javascript runtime",
    );
  }

  const apu = partyInfo(joseHeader, "apu");
  const apv = partyInfo(joseHeader, "apv");
  checkPartyInfo(apu, apv);

  const cleanEpk: NodeJsonWebKey = { ...(epk as NodeJsonWebKey) };
  delete cleanEpk.alg;
  delete cleanEpk.use;
  delete cleanEpk.key_ops;
  delete cleanEpk.ext;

  let epkPublicKey: KeyObject;
  try {
    epkPublicKey = createPublicKey({
      key: cleanEpk,
      format: "jwk",
    });
  } catch (cause) {
    throw new JWEDecryptionFailed(undefined, { cause });
  }
  return { epkPublicKey, apu, apv };
}

/**
 * Ensures `encrypted_key` is absent for direct key management (`"dir"` / `"ECDH-ES"`).
 * @param hasEncryptedKey - Whether the JWE contained a non-empty `encrypted_key` segment.
 */
function assertNoEncryptedKey(hasEncryptedKey: boolean): void {
  if (hasEncryptedKey) {
    throw new JWEInvalid("Encountered unexpected JWE Encrypted Key");
  }
}

/**
 * Synchronously derives or wraps the Content Encryption Key for a JWE recipient.
 * @param entry - JWE key management descriptor.
 * @param enc - Content encryption descriptor.
 * @param key - Prepared runtime key (`Uint8Array` or `KeyObject`).
 * @param joseHeader - Normalized JOSE header object.
 * @param providedCek - Optional caller-supplied CEK.
 * @param providedParameters - Optional caller-supplied key management parameters.
 * @returns Tuple of `[cek, encryptedKey, headerParameters]`.
 */
export function encryptKeyManagementSync(
  entry: JweAlgorithmDescriptor,
  enc: JweEncryptionDescriptor,
  key: KeyObject | Uint8Array,
  joseHeader: JWEHeaderParameters,
  providedCek?: Uint8Array,
  providedParameters: JWEKeyManagementHeaderParameters = {},
): [
  cek: KeyObject | Uint8Array,
  encryptedKey: Uint8Array | undefined,
  parameters: JWEHeaderParameters | undefined,
] {
  if (entry.family === "dir") {
    return [key, undefined, undefined];
  }

  const cek =
    entry.family === "ECDH" && entry.kwBits === undefined
      ? EMPTY_BYTES
      : makeCek(enc, providedCek);

  switch (entry.family) {
    case "AES-KW": {
      return [cek, runAesKwSync("wrap", entry.kwBits, key, cek), undefined];
    }
    case "AES-GCMKW": {
      if (
        providedParameters.iv !== undefined &&
        !(providedParameters.iv instanceof Uint8Array)
      ) {
        throw new TypeError('"iv" must be an instance of Uint8Array');
      }
      const gcmEnc = resolveJweEncryption(entry.alg.slice(0, -2));
      const wrapped = encryptContentSync(
        gcmEnc,
        cek,
        key,
        providedParameters.iv,
        EMPTY_BYTES,
      );
      return [
        cek,
        wrapped.ciphertext,
        {
          iv: encodeBase64url(wrapped.iv),
          tag: encodeBase64url(wrapped.tag),
        },
      ];
    }
    case "PBKDF2": {
      const { p2c, p2s, salt } = resolvePbes2EncryptParams(
        entry.alg,
        providedParameters,
      );
      const passBytes = key instanceof Uint8Array ? key : key.export();
      const derivedKek = pbkdf2Sync(
        passBytes,
        salt,
        p2c,
        entry.kwBits >> 3,
        entry.pbkdf2Digest,
      );
      return [
        cek,
        runAesKwSync("wrap", entry.kwBits, derivedKek, cek),
        { p2c, p2s: encodeBase64url(p2s) },
      ];
    }
    case "RSA-OAEP": {
      const wrapped = publicEncrypt(
        {
          key: key as KeyObject,
          padding: constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: entry.oaepHash,
        },
        cek,
      );
      return [cek, wrapped, undefined];
    }
    case "ECDH": {
      const recipientPublicKey = key as KeyObject;
      const { apu, apv, providedApu, providedApv } = resolveEncryptPartyInfo(
        joseHeader,
        providedParameters,
      );

      let ephemeralPrivateKey: KeyObject;
      if ("epk" in providedParameters && providedParameters.epk !== undefined) {
        const preparedEpk = prepareKeySync(
          entry,
          providedParameters.epk,
          "decrypt",
        );
        ephemeralPrivateKey = preparedEpk.runtime as KeyObject;
      } else if (recipientPublicKey.asymmetricKeyType === "x25519") {
        ephemeralPrivateKey = generateKeyPairSync("x25519").privateKey;
      } else {
        const namedCurve = String(
          recipientPublicKey.asymmetricKeyDetails?.namedCurve,
        );
        ephemeralPrivateKey = generateKeyPairSync("ec", {
          namedCurve,
        }).privateKey;
      }

      const exportedPub = createPublicKey(ephemeralPrivateKey).export({
        format: "jwk",
      });
      const sharedZ = diffieHellman({
        privateKey: ephemeralPrivateKey,
        publicKey: recipientPublicKey,
      });

      return finishEcdhEncrypt(
        entry,
        enc,
        sharedZ,
        exportedPub,
        apu,
        apv,
        providedApu,
        providedApv,
        cek,
      );
    }
  }
}

/**
 * Asynchronously derives or wraps the Content Encryption Key, supporting non-extractable `CryptoKey`s.
 * @param entry - JWE key management descriptor.
 * @param enc - Content encryption descriptor.
 * @param key - Prepared runtime key (`Uint8Array`, `KeyObject`, or non-extractable `CryptoKey`).
 * @param joseHeader - Normalized JOSE header object.
 * @param providedCek - Optional caller-supplied CEK.
 * @param providedParameters - Optional caller-supplied key management parameters.
 * @returns Tuple of `[cek, encryptedKey, headerParameters]`.
 */
export async function encryptKeyManagementAsync(
  entry: JweAlgorithmDescriptor,
  enc: JweEncryptionDescriptor,
  key: CryptoKey | KeyObject | Uint8Array,
  joseHeader: JWEHeaderParameters,
  providedCek?: Uint8Array,
  providedParameters: JWEKeyManagementHeaderParameters = {},
): Promise<
  [
    cek: CryptoKey | KeyObject | Uint8Array,
    encryptedKey: Uint8Array | undefined,
    parameters: JWEHeaderParameters | undefined,
  ]
> {
  if (
    !isCryptoKey(key) &&
    !(
      entry.family === "ECDH" &&
      isNonExtractableCryptoKey(providedParameters.epk)
    )
  ) {
    return encryptKeyManagementSync(
      entry,
      enc,
      key,
      joseHeader,
      providedCek,
      providedParameters,
    );
  }

  if (entry.family === "dir") {
    return [key, undefined, undefined];
  }

  const cek =
    entry.family === "ECDH" && entry.kwBits === undefined
      ? EMPTY_BYTES
      : makeCek(enc, providedCek);

  switch (entry.family) {
    case "ECDH": {
      const { apu, apv, providedApu, providedApv } = resolveEncryptPartyInfo(
        joseHeader,
        providedParameters,
      );
      const subtle = crypto.subtle as SubtleCrypto & {
        getPublicKey?: (
          ck: CryptoKey,
          usages: KeyUsage[],
        ) => Promise<CryptoKey>;
      };
      const recipientCk: CryptoKey = isCryptoKey(key)
        ? key
        : ecdhKeyObjectToCryptoKey(key as KeyObject, []);

      let epkPrivate: CryptoKey;
      if (providedParameters.epk !== undefined) {
        const preparedEpk = prepareKey(
          entry,
          providedParameters.epk,
          "decrypt",
        );
        epkPrivate = isCryptoKey(preparedEpk.runtime)
          ? preparedEpk.runtime
          : ecdhKeyObjectToCryptoKey(preparedEpk.runtime as KeyObject, [
              "deriveBits",
            ]);
      } else {
        epkPrivate = (
          (await subtle.generateKey(recipientCk.algorithm, true, [
            "deriveBits",
          ])) as CryptoKeyPair
        ).privateKey;
      }

      let exportablePub = epkPrivate;
      if (!exportablePub.extractable) {
        if (typeof subtle.getPublicKey !== "function") {
          throw new TypeError('CryptoKey for "epk" must be extractable');
        }
        exportablePub = await subtle.getPublicKey(epkPrivate, []);
      }

      const pubJwk = await subtle.exportKey("jwk", exportablePub);
      const sharedZ = new Uint8Array(
        await subtle.deriveBits(
          { name: recipientCk.algorithm.name, public: recipientCk },
          epkPrivate,
          ecdhZBits(recipientCk.algorithm),
        ),
      );

      return finishEcdhEncrypt(
        entry,
        enc,
        sharedZ,
        pubJwk,
        apu,
        apv,
        providedApu,
        providedApv,
        cek,
      );
    }
    case "RSA-OAEP": {
      const wrapped = new Uint8Array(
        await crypto.subtle.encrypt(
          "RSA-OAEP",
          key as CryptoKey,
          cek as Uint8Array<ArrayBuffer>,
        ),
      );
      return [cek, wrapped, undefined];
    }
    case "AES-KW": {
      const tempKey = await crypto.subtle.importKey(
        "raw",
        cek as Uint8Array<ArrayBuffer>,
        { name: "HMAC", hash: "SHA-256" },
        true,
        ["sign"],
      );
      const wrapped = new Uint8Array(
        await crypto.subtle.wrapKey("raw", tempKey, key as CryptoKey, "AES-KW"),
      );
      return [cek, wrapped, undefined];
    }
    case "AES-GCMKW": {
      if (
        providedParameters.iv !== undefined &&
        !(providedParameters.iv instanceof Uint8Array)
      ) {
        throw new TypeError('"iv" must be an instance of Uint8Array');
      }
      const iv = providedParameters.iv ?? randomBytesSync(12);
      if (iv.byteLength !== 12) {
        throw new JWEInvalid("Invalid Initialization Vector length");
      }
      const encrypted = new Uint8Array(
        await crypto.subtle.encrypt(
          {
            name: "AES-GCM",
            iv: iv as Uint8Array<ArrayBuffer>,
            additionalData: EMPTY_BYTES,
            tagLength: 128,
          },
          key as CryptoKey,
          cek as Uint8Array<ArrayBuffer>,
        ),
      );
      return [
        cek,
        encrypted.subarray(0, -16),
        {
          iv: encodeBase64url(iv),
          tag: encodeBase64url(encrypted.subarray(-16)),
        },
      ];
    }
    case "PBKDF2": {
      const { p2c, p2s, salt } = resolvePbes2EncryptParams(
        entry.alg,
        providedParameters,
      );
      const derivedKek = new Uint8Array(
        await crypto.subtle.deriveBits(
          {
            name: "PBKDF2",
            hash: entry.subtle.hash,
            iterations: p2c,
            salt: salt as Uint8Array<ArrayBuffer>,
          },
          key as CryptoKey,
          entry.kwBits,
        ),
      );
      return [
        cek,
        runAesKwSync("wrap", entry.kwBits, derivedKek, cek),
        { p2c, p2s: encodeBase64url(p2s) },
      ];
    }
  }
}

/**
 * Synchronously unwraps or derives the Content Encryption Key during JWE decryption.
 * @param entry - JWE key management descriptor.
 * @param enc - Content encryption descriptor.
 * @param key - Prepared runtime key (`Uint8Array` or `KeyObject`).
 * @param encryptedKey - Decoded `encrypted_key` bytes (defaults to `EMPTY_BYTES`).
 * @param hasEncryptedKey - Whether the JWE contained a non-empty `encrypted_key` segment.
 * @param joseHeader - Combined JOSE header object.
 * @param maxPBES2Count - Optional maximum PBES2 iteration count (defaults to `10000`).
 * @returns Unwrapped or derived Content Encryption Key.
 */
export function decryptKeyManagementSync(
  entry: JweAlgorithmDescriptor,
  enc: JweEncryptionDescriptor,
  key: KeyObject | Uint8Array,
  encryptedKey: Uint8Array,
  hasEncryptedKey: boolean,
  joseHeader: JWEHeaderParameters,
  maxPBES2Count?: number,
): KeyObject | Uint8Array {
  if (entry.family === "dir") {
    assertNoEncryptedKey(hasEncryptedKey);
    return key;
  }

  switch (entry.family) {
    case "AES-KW": {
      return runAesKwSync("unwrap", entry.kwBits, key, encryptedKey);
    }
    case "AES-GCMKW": {
      const { iv, tag } = parseGcmKwHeader(joseHeader);
      const gcmEnc = resolveJweEncryption(entry.alg.slice(0, -2));
      return decryptContentSync(
        gcmEnc,
        key,
        encryptedKey,
        iv,
        tag,
        EMPTY_BYTES,
      );
    }
    case "PBKDF2": {
      const { p2c, salt } = parsePbes2Header(
        entry.alg,
        joseHeader,
        maxPBES2Count,
      );
      const passBytes = key instanceof Uint8Array ? key : key.export();
      const derivedKek = pbkdf2Sync(
        passBytes,
        salt,
        p2c,
        entry.kwBits >> 3,
        entry.pbkdf2Digest,
      );
      return runAesKwSync("unwrap", entry.kwBits, derivedKek, encryptedKey);
    }
    case "RSA-OAEP": {
      return privateDecrypt(
        {
          key: key as KeyObject,
          padding: constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: entry.oaepHash,
        },
        encryptedKey,
      );
    }
    case "ECDH": {
      if (entry.kwBits === undefined) {
        assertNoEncryptedKey(hasEncryptedKey);
      }
      const { epkPublicKey, apu, apv } = importEpkPublicKey(joseHeader);
      const sharedZ = diffieHellman({
        privateKey: key as KeyObject,
        publicKey: epkPublicKey,
      });
      return finishEcdhDecrypt(entry, enc, sharedZ, apu, apv, encryptedKey);
    }
  }
}

/**
 * Asynchronously unwraps or derives the Content Encryption Key for a non-extractable `CryptoKey`.
 * @param entry - JWE key management descriptor.
 * @param enc - Content encryption descriptor.
 * @param key - Prepared non-extractable `CryptoKey`.
 * @param encryptedKey - Decoded `encrypted_key` bytes (defaults to `EMPTY_BYTES`).
 * @param hasEncryptedKey - Whether the JWE contained a non-empty `encrypted_key` segment.
 * @param joseHeader - Combined JOSE header object.
 * @param maxPBES2Count - Optional maximum PBES2 iteration count (defaults to `10000`).
 * @returns Unwrapped or derived raw CEK bytes or non-extractable `CryptoKey`.
 */
export async function decryptKeyManagementAsync(
  entry: JweAlgorithmDescriptor,
  enc: JweEncryptionDescriptor,
  key: CryptoKey,
  encryptedKey: Uint8Array,
  hasEncryptedKey: boolean,
  joseHeader: JWEHeaderParameters,
  maxPBES2Count?: number,
): Promise<CryptoKey | Uint8Array> {
  if (entry.family === "dir") {
    assertNoEncryptedKey(hasEncryptedKey);
    return key;
  }

  switch (entry.family) {
    case "RSA-OAEP": {
      return new Uint8Array(
        await crypto.subtle.decrypt(
          "RSA-OAEP",
          key,
          encryptedKey as Uint8Array<ArrayBuffer>,
        ),
      );
    }
    case "AES-KW": {
      const unwrapped = await crypto.subtle.unwrapKey(
        "raw",
        encryptedKey as Uint8Array<ArrayBuffer>,
        key,
        "AES-KW",
        { name: "HMAC", hash: "SHA-256" },
        true,
        ["sign"],
      );
      return new Uint8Array(await crypto.subtle.exportKey("raw", unwrapped));
    }
    case "AES-GCMKW": {
      const { iv, tag } = parseGcmKwHeader(joseHeader);
      const combined = new Uint8Array(encryptedKey.byteLength + tag.byteLength);
      combined.set(encryptedKey, 0);
      combined.set(tag, encryptedKey.byteLength);
      return new Uint8Array(
        await crypto.subtle.decrypt(
          {
            name: "AES-GCM",
            iv: iv as Uint8Array<ArrayBuffer>,
            additionalData: EMPTY_BYTES,
            tagLength: 128,
          },
          key,
          combined,
        ),
      );
    }
    case "ECDH": {
      if (entry.kwBits === undefined) {
        assertNoEncryptedKey(hasEncryptedKey);
      }
      const { epkPublicKey, apu, apv } = importEpkPublicKey(joseHeader);
      const epkPub = ecdhKeyObjectToCryptoKey(epkPublicKey, []);
      const sharedZ = new Uint8Array(
        await crypto.subtle.deriveBits(
          { name: key.algorithm.name, public: epkPub },
          key,
          ecdhZBits(key.algorithm),
        ),
      );
      return finishEcdhDecrypt(entry, enc, sharedZ, apu, apv, encryptedKey);
    }
    case "PBKDF2": {
      const { p2c, salt } = parsePbes2Header(
        entry.alg,
        joseHeader,
        maxPBES2Count,
      );
      const derivedKek = new Uint8Array(
        await crypto.subtle.deriveBits(
          {
            name: "PBKDF2",
            hash: entry.subtle.hash,
            iterations: p2c,
            salt: salt as Uint8Array<ArrayBuffer>,
          },
          key,
          entry.kwBits,
        ),
      );
      return runAesKwSync("unwrap", entry.kwBits, derivedKek, encryptedKey);
    }
  }
}
