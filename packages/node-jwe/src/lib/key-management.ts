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
  type JweEncryptionDescriptor,
  resolveJweAlgorithm,
  resolveJweEncryption,
} from "./algorithms.js";
import {
  decodeJweMember,
  encodeBase64url,
  isPlainObject,
} from "./base64url.js";
import {
  decryptContentSync,
  encryptContentSync,
} from "./content-encryption.js";
import { isCryptoKey, prepareKey, prepareKeySync } from "./keys.js";
import { randomBytesSync } from "./random.js";

const encoder = new TextEncoder();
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

/**
 * Encodes an unsigned 32-bit integer as a 4-byte big-endian buffer.
 * @param value - Unsigned 32-bit integer.
 * @returns 4-byte big-endian buffer.
 */
function uint32be(value: number): Uint8Array {
  return new Uint8Array([
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ]);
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
  apu: Uint8Array = new Uint8Array(0),
  apv: Uint8Array = new Uint8Array(0),
): Uint8Array {
  const algBytes = encoder.encode(algorithmId);
  const dkLen = keyDataLenBits >> 3;
  const reps = Math.ceil(dkLen / 32);
  const out = new Uint8Array(reps * 32);
  for (let i = 1; i <= reps; i++) {
    const hash = createHash("sha256");
    hash.update(uint32be(i));
    hash.update(sharedSecret);
    hash.update(uint32be(algBytes.byteLength));
    hash.update(algBytes);
    hash.update(uint32be(apu.byteLength));
    hash.update(apu);
    hash.update(uint32be(apv.byteLength));
    hash.update(apv);
    hash.update(uint32be(keyDataLenBits));
    out.set(hash.digest(), (i - 1) * 32);
  }
  return out.slice(0, dkLen);
}

/**
 * Maps an AES Key Wrap bit size to its OpenSSL cipher identifier.
 * @param kwBits - AES Key Wrap bit size (`128`, `192`, or `256`).
 * @returns OpenSSL AES Key Wrap cipher name.
 */
function aesKwCipherName(
  kwBits: 128 | 192 | 256,
): "id-aes128-wrap" | "id-aes192-wrap" | "id-aes256-wrap" {
  return kwBits === 128
    ? "id-aes128-wrap"
    : kwBits === 192
      ? "id-aes192-wrap"
      : "id-aes256-wrap";
}

/**
 * Wraps a Content Encryption Key using RFC 3394 AES Key Wrap.
 * @param kwBits - Key Encryption Key bit length (`128`, `192`, or `256`).
 * @param kek - Raw Key Encryption Key bytes.
 * @param cekToWrap - Raw Content Encryption Key bytes to wrap.
 * @returns Wrapped key bytes.
 */
function aesKwWrapSync(
  kwBits: 128 | 192 | 256,
  kek: KeyObject | Uint8Array,
  cekToWrap: Uint8Array,
): Uint8Array {
  const kekBytes =
    kek instanceof Uint8Array ? kek.byteLength : (kek.symmetricKeySize ?? 0);
  if (kekBytes !== kwBits >> 3) {
    throw new JWEInvalid(
      `Invalid Key Encryption Key length. Expected ${kwBits} bits, got ${kekBytes << 3} bits`,
    );
  }
  const cipher = createCipheriv(aesKwCipherName(kwBits), kek, AES_KW_IV);
  const p1 = cipher.update(cekToWrap);
  const p2 = cipher.final();
  const out = new Uint8Array(p1.byteLength + p2.byteLength);
  out.set(p1, 0);
  out.set(p2, p1.byteLength);
  return out;
}

/**
 * Unwraps a Content Encryption Key using RFC 3394 AES Key Wrap.
 * @param kwBits - Key Encryption Key bit length (`128`, `192`, or `256`).
 * @param kek - Raw Key Encryption Key bytes.
 * @param wrappedKey - Wrapped key bytes.
 * @returns Unwrapped raw Content Encryption Key bytes.
 */
function aesKwUnwrapSync(
  kwBits: 128 | 192 | 256,
  kek: KeyObject | Uint8Array,
  wrappedKey: Uint8Array,
): Uint8Array {
  const kekBytes =
    kek instanceof Uint8Array ? kek.byteLength : (kek.symmetricKeySize ?? 0);
  if (kekBytes !== kwBits >> 3) {
    throw new JWEInvalid(
      `Invalid Key Encryption Key length. Expected ${kwBits} bits, got ${kekBytes << 3} bits`,
    );
  }
  const decipher = createDecipheriv(aesKwCipherName(kwBits), kek, AES_KW_IV);
  const p1 = decipher.update(wrappedKey);
  const p2 = decipher.final();
  const out = new Uint8Array(p1.byteLength + p2.byteLength);
  out.set(p1, 0);
  out.set(p2, p1.byteLength);
  return out;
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
  const algBytes = encoder.encode(alg);
  const salt = new Uint8Array(algBytes.byteLength + 1 + p2s.byteLength);
  salt.set(algBytes, 0);
  salt[algBytes.byteLength] = 0;
  salt.set(p2s, algBytes.byteLength + 1);
  return salt;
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
 * Validates the `maxPBES2Count` option when provided.
 * @param value - Optional `maxPBES2Count` option value.
 */
function validateMaxPBES2Count(value: number | undefined): void {
  if (
    value !== undefined &&
    value !== Infinity &&
    (!Number.isSafeInteger(value) || value < 1)
  ) {
    throw new TypeError(
      "maxPBES2Count must be a positive safe integer or Infinity",
    );
  }
}

/**
 * Validates ECDH-ES `"epk"`, `"apu"`, and `"apv"` JOSE header fields during decryption.
 * @param joseHeader - Parsed JOSE header object.
 * @returns Validated `epk` record and decoded `apu` / `apv` byte arrays.
 */
function validateEpkHeader(joseHeader: JWEHeaderParameters): {
  epkRecord: NodeJsonWebKey;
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
  const epkRecord = epk;
  if (
    (epkRecord.kty !== "EC" && epkRecord.kty !== "OKP") ||
    (epkRecord.kty === "OKP" && epkRecord.crv !== "X25519")
  ) {
    throw new JOSENotSupported(
      'Invalid or unsupported JWK "alg" (Algorithm) Parameter value',
    );
  }
  if (
    epkRecord.kty === "EC" &&
    epkRecord.crv !== "P-256" &&
    epkRecord.crv !== "P-384" &&
    epkRecord.crv !== "P-521"
  ) {
    throw new JOSENotSupported(
      "ECDH with the provided key is not allowed or not supported by your javascript runtime",
    );
  }

  const apu = partyInfo(joseHeader, "apu");
  const apv = partyInfo(joseHeader, "apv");
  checkPartyInfo(apu, apv);
  return { epkRecord, apu, apv };
}

/**
 * Ensures `encrypted_key` is present when required by the key management algorithm.
 * @param encryptedKey - Decoded `encrypted_key` bytes or `undefined`.
 * @returns Non-undefined `encrypted_key` bytes.
 */
function assertEncryptedKey(encryptedKey: Uint8Array | undefined): Uint8Array {
  if (encryptedKey === undefined) {
    throw new JWEInvalid("JWE Encrypted Key missing");
  }
  return encryptedKey;
}

/**
 * Ensures `encrypted_key` is absent for direct key management (`"dir"` / `"ECDH-ES"`).
 * @param encryptedKey - Decoded `encrypted_key` bytes or `undefined`.
 */
function assertNoEncryptedKey(encryptedKey: Uint8Array | undefined): void {
  if (encryptedKey !== undefined) {
    throw new JWEInvalid("Encountered unexpected JWE Encrypted Key");
  }
}

/**
 * Synchronously derives or wraps the Content Encryption Key for a JWE recipient.
 * @param alg - JWE `"alg"` identifier.
 * @param enc - Content encryption descriptor.
 * @param key - Prepared runtime key (`Uint8Array` or `KeyObject`).
 * @param joseHeader - Normalized JOSE header object.
 * @param providedCek - Optional caller-supplied CEK.
 * @param providedParameters - Optional caller-supplied key management parameters.
 * @returns Tuple of `[cek, encryptedKey, headerParameters]`.
 */
export function encryptKeyManagementSync(
  alg: string,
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
  const entry = resolveJweAlgorithm(alg);
  if (entry.family === "dir") {
    return [key, undefined, undefined];
  }

  const makeCek = () => providedCek ?? randomBytesSync(enc.cekBits >> 3);

  switch (entry.family) {
    case "AES-KW": {
      const cek = makeCek();
      return [cek, aesKwWrapSync(entry.kwBits, key, cek), undefined];
    }
    case "AES-GCMKW": {
      if (
        providedParameters.iv !== undefined &&
        !(providedParameters.iv instanceof Uint8Array)
      ) {
        throw new TypeError('"iv" must be an instance of Uint8Array');
      }
      const cek = makeCek();
      const gcmEnc = resolveJweEncryption(alg.slice(0, -2));
      const wrapped = encryptContentSync(
        gcmEnc,
        cek,
        key,
        providedParameters.iv,
        new Uint8Array(0),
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
      const cek = makeCek();
      const p2c = providedParameters.p2c ?? 2048;
      const p2s = providedParameters.p2s ?? randomBytesSync(16);
      const salt = buildPbes2Salt(alg, p2s, p2c);
      const passBytes = key instanceof Uint8Array ? key : key.export();
      const derivedKek = new Uint8Array(
        pbkdf2Sync(passBytes, salt, p2c, entry.kwBits >> 3, entry.pbkdf2Digest),
      );
      return [
        cek,
        aesKwWrapSync(entry.kwBits, derivedKek, cek),
        { p2c, p2s: encodeBase64url(p2s) },
      ];
    }
    case "RSA-OAEP": {
      const cek = makeCek();
      const wrapped = new Uint8Array(
        publicEncrypt(
          {
            key: key as KeyObject,
            padding: constants.RSA_PKCS1_OAEP_PADDING,
            oaepHash: entry.oaepHash,
          },
          cek,
        ),
      );
      return [cek, wrapped, undefined];
    }
    case "ECDH": {
      const recipientPublicKey = key as KeyObject;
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
        const namedCurve =
          recipientPublicKey.asymmetricKeyDetails?.namedCurve ?? "prime256v1";
        ephemeralPrivateKey = generateKeyPairSync("ec", {
          namedCurve,
        }).privateKey;
      }

      const exportedPub = createPublicKey(ephemeralPrivateKey).export({
        format: "jwk",
      });
      const sharedZ = new Uint8Array(
        diffieHellman({
          privateKey: ephemeralPrivateKey,
          publicKey: recipientPublicKey,
        }),
      );
      const kdfAlg = entry.kwBits === undefined ? enc.alg : alg;
      const kdfBits = entry.kwBits ?? enc.cekBits;
      const derived = concatKdfSync(sharedZ, kdfBits, kdfAlg, apu, apv);

      const epkJwk: Record<string, unknown> = {
        x: exportedPub.x,
        crv: exportedPub.crv,
        kty: exportedPub.kty,
      };
      if (exportedPub.kty === "EC") {
        epkJwk.y = exportedPub.y;
      }
      const parameters: JWEHeaderParameters = { epk: epkJwk };
      if (providedApu !== undefined) {
        parameters.apu = encodeBase64url(providedApu);
      }
      if (providedApv !== undefined) {
        parameters.apv = encodeBase64url(providedApv);
      }

      if (entry.kwBits === undefined) {
        return [derived, undefined, parameters];
      }
      const cek = makeCek();
      return [cek, aesKwWrapSync(entry.kwBits, derived, cek), parameters];
    }
  }
}

/**
 * Asynchronously derives or wraps the Content Encryption Key, supporting non-extractable `CryptoKey`s.
 * @param alg - JWE `"alg"` identifier.
 * @param enc - Content encryption descriptor.
 * @param key - Prepared runtime key (`Uint8Array`, `KeyObject`, or non-extractable `CryptoKey`).
 * @param joseHeader - Normalized JOSE header object.
 * @param providedCek - Optional caller-supplied CEK.
 * @param providedParameters - Optional caller-supplied key management parameters.
 * @returns Tuple of `[cek, encryptedKey, headerParameters]`.
 */
export async function encryptKeyManagementAsync(
  alg: string,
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
      isCryptoKey(providedParameters.epk) && !providedParameters.epk.extractable
    )
  ) {
    return encryptKeyManagementSync(
      alg,
      enc,
      key,
      joseHeader,
      providedCek,
      providedParameters,
    );
  }

  const entry = resolveJweAlgorithm(alg);
  if (entry.family === "dir") {
    return [key, undefined, undefined];
  }

  const makeCek = () => providedCek ?? randomBytesSync(enc.cekBits >> 3);

  switch (entry.family) {
    case "ECDH": {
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
      const subtle = crypto.subtle as SubtleCrypto & {
        getPublicKey?: (
          ck: CryptoKey,
          usages: KeyUsage[],
        ) => Promise<CryptoKey>;
      };
      const recipientCk: CryptoKey = isCryptoKey(key)
        ? key
        : ((key as KeyObject).toCryptoKey(
            (key as KeyObject).asymmetricKeyType === "x25519"
              ? { name: "X25519" }
              : {
                  name: "ECDH",
                  namedCurve:
                    (key as KeyObject).asymmetricKeyDetails?.namedCurve ===
                    "prime256v1"
                      ? "P-256"
                      : (key as KeyObject).asymmetricKeyDetails?.namedCurve ===
                          "secp384r1"
                        ? "P-384"
                        : "P-521",
                },
            true,
            [],
          ) as unknown as CryptoKey);

      let epkPrivate: CryptoKey;
      if (providedParameters.epk !== undefined) {
        const preparedEpk = prepareKey(
          entry,
          providedParameters.epk,
          "decrypt",
        );
        epkPrivate = isCryptoKey(preparedEpk.runtime)
          ? preparedEpk.runtime
          : ((preparedEpk.runtime as KeyObject).toCryptoKey(
              recipientCk.algorithm,
              true,
              ["deriveBits"],
            ) as unknown as CryptoKey);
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
      const zBits =
        recipientCk.algorithm.name === "X25519"
          ? 256
          : Math.ceil(
              Number.parseInt(
                (recipientCk.algorithm as EcKeyAlgorithm).namedCurve.slice(-3),
                10,
              ) / 8,
            ) << 3;
      const sharedZ = new Uint8Array(
        await subtle.deriveBits(
          { name: recipientCk.algorithm.name, public: recipientCk },
          epkPrivate,
          zBits,
        ),
      );

      const kdfAlg = entry.kwBits === undefined ? enc.alg : alg;
      const kdfBits = entry.kwBits ?? enc.cekBits;
      const derivedKey = concatKdfSync(sharedZ, kdfBits, kdfAlg, apu, apv);

      const epkOut: Record<string, unknown> = {
        x: pubJwk.x,
        crv: pubJwk.crv,
        kty: pubJwk.kty,
      };
      if (pubJwk.kty === "EC") {
        epkOut.y = pubJwk.y;
      }
      const parameters: JWEHeaderParameters = { epk: epkOut };
      if (providedApu !== undefined) {
        parameters.apu = encodeBase64url(providedApu);
      }
      if (providedApv !== undefined) {
        parameters.apv = encodeBase64url(providedApv);
      }
      if (entry.kwBits === undefined) {
        return [derivedKey, undefined, parameters];
      }
      const cek = makeCek();
      return [cek, aesKwWrapSync(entry.kwBits, derivedKey, cek), parameters];
    }
    case "RSA-OAEP": {
      const cek = makeCek();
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
      const cek = makeCek();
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
      const cek = makeCek();
      const iv = providedParameters.iv ?? randomBytesSync(12);
      if (iv.byteLength !== 12) {
        throw new JWEInvalid("Invalid Initialization Vector length");
      }
      const encrypted = new Uint8Array(
        await crypto.subtle.encrypt(
          {
            name: "AES-GCM",
            iv: iv as Uint8Array<ArrayBuffer>,
            additionalData: new Uint8Array(0),
            tagLength: 128,
          },
          key as CryptoKey,
          cek as Uint8Array<ArrayBuffer>,
        ),
      );
      return [
        cek,
        encrypted.slice(0, -16),
        {
          iv: encodeBase64url(iv),
          tag: encodeBase64url(encrypted.slice(-16)),
        },
      ];
    }
    case "PBKDF2": {
      const cek = makeCek();
      const p2c = providedParameters.p2c ?? 2048;
      const p2s = providedParameters.p2s ?? randomBytesSync(16);
      const salt = buildPbes2Salt(alg, p2s, p2c);
      const derivedKek = new Uint8Array(
        await crypto.subtle.deriveBits(
          {
            name: "PBKDF2",
            hash: `SHA-${alg.slice(8, 11)}`,
            iterations: p2c,
            salt: salt as Uint8Array<ArrayBuffer>,
          },
          key as CryptoKey,
          entry.kwBits,
        ),
      );
      return [
        cek,
        aesKwWrapSync(entry.kwBits, derivedKek, cek),
        { p2c, p2s: encodeBase64url(p2s) },
      ];
    }
  }
}

/**
 * Synchronously unwraps or derives the Content Encryption Key during JWE decryption.
 * @param alg - JWE `"alg"` identifier.
 * @param enc - Content encryption descriptor.
 * @param key - Prepared runtime key (`Uint8Array` or `KeyObject`).
 * @param encryptedKey - Decoded `encrypted_key` bytes when present.
 * @param joseHeader - Combined JOSE header object.
 * @param maxPBES2Count - Optional maximum PBES2 iteration count (defaults to `10000`).
 * @returns Unwrapped or derived raw Content Encryption Key bytes.
 */
export function decryptKeyManagementSync(
  alg: string,
  enc: JweEncryptionDescriptor,
  key: KeyObject | Uint8Array,
  encryptedKey: Uint8Array | undefined,
  joseHeader: JWEHeaderParameters,
  maxPBES2Count?: number,
): KeyObject | Uint8Array {
  const entry = resolveJweAlgorithm(alg);
  if (entry.family === "dir") {
    assertNoEncryptedKey(encryptedKey);
    return key;
  }

  switch (entry.family) {
    case "AES-KW": {
      const ek = assertEncryptedKey(encryptedKey);
      return aesKwUnwrapSync(entry.kwBits, key, ek);
    }
    case "AES-GCMKW": {
      const ek = assertEncryptedKey(encryptedKey);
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
      const gcmEnc = resolveJweEncryption(alg.slice(0, -2));
      return decryptContentSync(gcmEnc, key, ek, iv, tag, new Uint8Array(0));
    }
    case "PBKDF2": {
      const ek = assertEncryptedKey(encryptedKey);
      if (typeof joseHeader.p2c !== "number") {
        throw new JWEInvalid(
          'JOSE Header "p2c" (PBES2 Count) missing or invalid',
        );
      }
      validateMaxPBES2Count(maxPBES2Count);
      const p2cLimit = maxPBES2Count ?? 10_000;
      if (joseHeader.p2c > p2cLimit) {
        throw new JWEInvalid(
          'JOSE Header "p2c" (PBES2 Count) out is of acceptable bounds',
        );
      }
      if (typeof joseHeader.p2s !== "string") {
        throw new JWEInvalid(
          'JOSE Header "p2s" (PBES2 Salt) missing or invalid',
        );
      }
      const p2s = decodeJweMember(joseHeader.p2s, "p2s");
      const salt = buildPbes2Salt(alg, p2s, joseHeader.p2c);
      const passBytes = key instanceof Uint8Array ? key : key.export();
      const derivedKek = new Uint8Array(
        pbkdf2Sync(
          passBytes,
          salt,
          joseHeader.p2c,
          entry.kwBits >> 3,
          entry.pbkdf2Digest,
        ),
      );
      return aesKwUnwrapSync(entry.kwBits, derivedKek, ek);
    }
    case "RSA-OAEP": {
      const ek = assertEncryptedKey(encryptedKey);
      return new Uint8Array(
        privateDecrypt(
          {
            key: key as KeyObject,
            padding: constants.RSA_PKCS1_OAEP_PADDING,
            oaepHash: entry.oaepHash,
          },
          ek,
        ),
      );
    }
    case "ECDH": {
      if (entry.kwBits === undefined) {
        assertNoEncryptedKey(encryptedKey);
      }
      const { epkRecord, apu, apv } = validateEpkHeader(joseHeader);
      let epkPublicKey: KeyObject;
      try {
        epkPublicKey = createPublicKey({
          key: epkRecord,
          format: "jwk",
        });
      } catch (cause) {
        throw new JWEDecryptionFailed(undefined, { cause });
      }
      const sharedZ = new Uint8Array(
        diffieHellman({
          privateKey: key as KeyObject,
          publicKey: epkPublicKey,
        }),
      );
      const kdfAlg = entry.kwBits === undefined ? enc.alg : alg;
      const kdfBits = entry.kwBits ?? enc.cekBits;
      const derived = concatKdfSync(sharedZ, kdfBits, kdfAlg, apu, apv);
      if (entry.kwBits === undefined) {
        return derived;
      }
      const ek = assertEncryptedKey(encryptedKey);
      return aesKwUnwrapSync(entry.kwBits, derived, ek);
    }
  }
}

/**
 * Asynchronously unwraps or derives the Content Encryption Key, supporting non-extractable `CryptoKey`s.
 * @param alg - JWE `"alg"` identifier.
 * @param enc - Content encryption descriptor.
 * @param key - Prepared runtime key (`Uint8Array`, `KeyObject`, or non-extractable `CryptoKey`).
 * @param encryptedKey - Decoded `encrypted_key` bytes when present.
 * @param joseHeader - Combined JOSE header object.
 * @param maxPBES2Count - Optional maximum PBES2 iteration count (defaults to `10000`).
 * @returns Unwrapped or derived raw CEK bytes or non-extractable `CryptoKey`.
 */
export async function decryptKeyManagementAsync(
  alg: string,
  enc: JweEncryptionDescriptor,
  key: CryptoKey | KeyObject | Uint8Array,
  encryptedKey: Uint8Array | undefined,
  joseHeader: JWEHeaderParameters,
  maxPBES2Count?: number,
): Promise<CryptoKey | KeyObject | Uint8Array> {
  if (!isCryptoKey(key)) {
    return decryptKeyManagementSync(
      alg,
      enc,
      key,
      encryptedKey,
      joseHeader,
      maxPBES2Count,
    );
  }

  const entry = resolveJweAlgorithm(alg);
  if (entry.family === "dir") {
    assertNoEncryptedKey(encryptedKey);
    return key;
  }

  switch (entry.family) {
    case "RSA-OAEP": {
      const ek = assertEncryptedKey(encryptedKey);
      return new Uint8Array(
        await crypto.subtle.decrypt(
          "RSA-OAEP",
          key,
          ek as Uint8Array<ArrayBuffer>,
        ),
      );
    }
    case "AES-KW": {
      const ek = assertEncryptedKey(encryptedKey);
      const unwrapped = await crypto.subtle.unwrapKey(
        "raw",
        ek as Uint8Array<ArrayBuffer>,
        key,
        "AES-KW",
        { name: "HMAC", hash: "SHA-256" },
        true,
        ["sign"],
      );
      return new Uint8Array(await crypto.subtle.exportKey("raw", unwrapped));
    }
    case "AES-GCMKW": {
      const ek = assertEncryptedKey(encryptedKey);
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
      const wrapIv = decodeJweMember(joseHeader.iv, "iv");
      const wrapTag = decodeJweMember(joseHeader.tag, "tag");
      if (wrapIv.byteLength !== 12) {
        throw new JWEInvalid("Invalid Initialization Vector length");
      }
      if (wrapTag.byteLength !== 16) {
        throw new JWEInvalid("Invalid Authentication Tag length");
      }
      const combined = new Uint8Array(ek.byteLength + wrapTag.byteLength);
      combined.set(ek, 0);
      combined.set(wrapTag, ek.byteLength);
      return new Uint8Array(
        await crypto.subtle.decrypt(
          {
            name: "AES-GCM",
            iv: wrapIv as Uint8Array<ArrayBuffer>,
            additionalData: new Uint8Array(0),
            tagLength: 128,
          },
          key,
          combined,
        ),
      );
    }
    case "ECDH": {
      if (entry.kwBits === undefined) {
        assertNoEncryptedKey(encryptedKey);
      }
      const { epkRecord, apu, apv } = validateEpkHeader(joseHeader);
      const epkPub = await crypto.subtle.importKey(
        "jwk",
        epkRecord as JsonWebKey,
        epkRecord.crv === "X25519"
          ? { name: "X25519" }
          : { name: "ECDH", namedCurve: String(epkRecord.crv) },
        true,
        [],
      );
      const zBits =
        key.algorithm.name === "X25519"
          ? 256
          : Math.ceil(
              Number.parseInt(
                (key.algorithm as EcKeyAlgorithm).namedCurve.slice(-3),
                10,
              ) / 8,
            ) << 3;
      const sharedZ = new Uint8Array(
        await crypto.subtle.deriveBits(
          { name: key.algorithm.name, public: epkPub },
          key,
          zBits,
        ),
      );
      const kdfAlg = entry.kwBits === undefined ? enc.alg : alg;
      const kdfBits = entry.kwBits ?? enc.cekBits;
      const derived = concatKdfSync(sharedZ, kdfBits, kdfAlg, apu, apv);
      if (entry.kwBits === undefined) {
        return derived;
      }
      const ek = assertEncryptedKey(encryptedKey);
      return aesKwUnwrapSync(entry.kwBits, derived, ek);
    }
    case "PBKDF2": {
      const ek = assertEncryptedKey(encryptedKey);
      if (typeof joseHeader.p2c !== "number") {
        throw new JWEInvalid(
          'JOSE Header "p2c" (PBES2 Count) missing or invalid',
        );
      }
      validateMaxPBES2Count(maxPBES2Count);
      const p2cLimit = maxPBES2Count ?? 10_000;
      if (joseHeader.p2c > p2cLimit) {
        throw new JWEInvalid(
          'JOSE Header "p2c" (PBES2 Count) out is of acceptable bounds',
        );
      }
      if (typeof joseHeader.p2s !== "string") {
        throw new JWEInvalid(
          'JOSE Header "p2s" (PBES2 Salt) missing or invalid',
        );
      }
      const p2s = decodeJweMember(joseHeader.p2s, "p2s");
      const salt = buildPbes2Salt(alg, p2s, joseHeader.p2c);
      const derivedKek = new Uint8Array(
        await crypto.subtle.deriveBits(
          {
            name: "PBKDF2",
            hash: `SHA-${alg.slice(8, 11)}`,
            iterations: joseHeader.p2c,
            salt: salt as Uint8Array<ArrayBuffer>,
          },
          key,
          entry.kwBits,
        ),
      );
      return aesKwUnwrapSync(entry.kwBits, derivedKek, ek);
    }
  }
}
