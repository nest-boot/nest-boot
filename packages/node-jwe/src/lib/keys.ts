import {
  createPrivateKey,
  createPublicKey,
  type JsonWebKey as NodeJsonWebKey,
  KeyObject,
} from "node:crypto";

import { JOSENotSupported } from "../errors.js";
import type { JWK } from "../types.js";
import type {
  JweAlgorithmDescriptor,
  JweEncryptionDescriptor,
} from "./algorithms.js";
import { decodeBase64url, isPlainObject } from "./base64url.js";

type AnyKeyDescriptor = JweAlgorithmDescriptor | JweEncryptionDescriptor;

const jwkKeyCache = new WeakMap<object, Record<string, KeyObject>>();

/**
 * Checks whether a value is a `CryptoKey` instance.
 * @param value - Candidate value to check.
 * @returns `true` if `value` is a `CryptoKey`.
 */
export function isCryptoKey(value: unknown): value is CryptoKey {
  if (
    typeof value === "object" &&
    value !== null &&
    (value as { [Symbol.toStringTag]?: string })[Symbol.toStringTag] ===
      "CryptoKey"
  ) {
    return true;
  }
  return typeof CryptoKey !== "undefined" && value instanceof CryptoKey;
}

/**
 * Checks whether a value is a non-extractable `CryptoKey` instance.
 * @param value - Candidate value to check.
 * @returns `true` if `value` is a `CryptoKey` with `extractable === false`.
 */
export function isNonExtractableCryptoKey(value: unknown): value is CryptoKey {
  return isCryptoKey(value) && !value.extractable;
}

/**
 * Checks whether a value is a Node `KeyObject` instance.
 * @param value - Candidate value to check.
 * @returns `true` if `value` is a `KeyObject`.
 */
function isKeyObject(value: unknown): value is KeyObject {
  return (
    (typeof value === "object" &&
      value !== null &&
      (value as { [Symbol.toStringTag]?: string })[Symbol.toStringTag] ===
        "KeyObject") ||
    value instanceof KeyObject
  );
}

/**
 * Formats a `jose`-compatible `TypeError` message for an invalid key input.
 * @param alg - Algorithm identifier being executed.
 * @param actual - Actual invalid key value supplied by caller.
 * @param types - Accepted key type labels.
 * @returns Human-readable `TypeError` diagnostic message.
 */
function formatInvalidKey(
  alg: string,
  actual: unknown,
  ...types: [string, string, string, ...string[]]
): string {
  const leading = types.slice(0, -1);
  const last = types[types.length - 1];
  let msg = `Key for the ${alg} algorithm must be one of type ${leading.join(", ")}, or ${last}.`;
  if (actual == null) {
    msg += ` Received ${String(actual)}`;
  } else if (typeof actual === "function" && actual.name) {
    msg += ` Received function ${actual.name}`;
  } else if (typeof actual === "object" && actual.constructor?.name) {
    msg += ` Received an instance of ${actual.constructor.name}`;
  }
  return msg;
}

/**
 * Validates asymmetric `KeyObject` key type, RSA modulus length, and ECDH curve support.
 * @param entry - Target algorithm descriptor.
 * @param ko - Asymmetric `KeyObject` to validate.
 */
function validateKeyObject(entry: AnyKeyDescriptor, ko: KeyObject): void {
  if (entry.subtle.name === "RSA-OAEP") {
    if (ko.asymmetricKeyType !== "rsa") {
      throw new TypeError(
        "KeyObject does not support this operation, its asymmetricKeyType must be rsa",
      );
    }
    const modulusLength = ko.asymmetricKeyDetails?.modulusLength;
    if (typeof modulusLength !== "number" || modulusLength < 2048) {
      throw new TypeError(
        `${entry.alg} requires key modulusLength to be 2048 bits or larger`,
      );
    }
  } else if (entry.subtle.name === "ECDH") {
    if (ko.asymmetricKeyType === "x25519") {
      return;
    }
    if (ko.asymmetricKeyType === "ec") {
      const curve = ko.asymmetricKeyDetails?.namedCurve;
      if (
        curve !== "prime256v1" &&
        curve !== "secp384r1" &&
        curve !== "secp521r1"
      ) {
        throw new JOSENotSupported(
          "ECDH with the provided key is not allowed or not supported by your javascript runtime",
        );
      }
      return;
    }
    throw new TypeError(
      "KeyObject does not support this operation, its asymmetricKeyType must be ec or x25519",
    );
  }
}

/**
 * Validates WebCrypto `CryptoKey` algorithm parameters, key lengths, curves, and usages.
 * @param entry - Target algorithm or encryption descriptor.
 * @param ck - `CryptoKey` instance to validate.
 * @param usage - Intended cryptographic operation (`"encrypt"` or `"decrypt"`).
 */
function validateCryptoKeyMetadata(
  entry: AnyKeyDescriptor,
  ck: CryptoKey,
  usage: "encrypt" | "decrypt",
): void {
  if ("cbc" in entry && entry.cbc) {
    throw new TypeError(
      "Key must be of type Uint8Array. Received an instance of CryptoKey",
    );
  }
  const alg = ck.algorithm as RsaHashedKeyAlgorithm &
    EcKeyAlgorithm &
    AesKeyAlgorithm;
  if (entry.subtle.name === "ECDH") {
    if (alg.name !== "ECDH" && alg.name !== "X25519") {
      throw new TypeError(
        "CryptoKey does not support this operation, its algorithm.name must be ECDH or X25519",
      );
    }
    if (
      alg.name === "ECDH" &&
      alg.namedCurve !== "P-256" &&
      alg.namedCurve !== "P-384" &&
      alg.namedCurve !== "P-521"
    ) {
      throw new JOSENotSupported(
        "ECDH with the provided key is not allowed or not supported by your javascript runtime",
      );
    }
    if (usage === "decrypt" && !ck.usages.includes("deriveBits")) {
      throw new TypeError(
        "CryptoKey does not support this operation, its usages must include deriveBits.",
      );
    }
    return;
  }

  if (alg.name !== entry.subtle.name) {
    throw new TypeError(
      `CryptoKey does not support this operation, its algorithm.name must be ${entry.subtle.name}`,
    );
  }
  if (
    "hash" in entry.subtle &&
    entry.subtle.hash &&
    alg.hash?.name !== entry.subtle.hash
  ) {
    throw new TypeError(
      `CryptoKey does not support this operation, its algorithm.hash must be ${entry.subtle.hash}`,
    );
  }
  if (
    "length" in entry.subtle &&
    entry.subtle.length !== undefined &&
    alg.length !== entry.subtle.length
  ) {
    throw new TypeError(
      `CryptoKey does not support this operation, its algorithm.length must be ${entry.subtle.length}`,
    );
  }
  if (entry.subtle.name === "RSA-OAEP") {
    const modulusLength = (ck.algorithm as RsaKeyAlgorithm).modulusLength;
    if (typeof modulusLength !== "number" || modulusLength < 2048) {
      throw new TypeError(
        `${entry.alg} requires key modulusLength to be 2048 bits or larger`,
      );
    }
    if (!ck.usages.includes(usage)) {
      throw new TypeError(
        `CryptoKey does not support this operation, its usages must include ${usage}.`,
      );
    }
  } else if (entry.subtle.name === "AES-KW") {
    const requiredUsage: KeyUsage =
      usage === "encrypt" ? "wrapKey" : "unwrapKey";
    if (!ck.usages.includes(requiredUsage)) {
      throw new TypeError(
        `CryptoKey does not support this operation, its usages must include ${requiredUsage}.`,
      );
    }
  } else if (entry.subtle.name === "PBKDF2") {
    if (!ck.usages.includes("deriveBits")) {
      throw new TypeError(
        "CryptoKey does not support this operation, its usages must include deriveBits.",
      );
    }
  } else if (entry.subtle.name === "AES-GCM") {
    if (!ck.usages.includes(usage)) {
      throw new TypeError(
        `CryptoKey does not support this operation, its usages must include ${usage}.`,
      );
    }
  }
}

/**
 * Validates and prepares a JWE key synchronously into a `Uint8Array` or `KeyObject`.
 * @param entry - JWE algorithm or content encryption descriptor.
 * @param key - Caller-supplied key or secret.
 * @param usage - Intended cryptographic operation (`"encrypt"` or `"decrypt"`).
 * @returns Prepared runtime key and value reported as resolved key.
 */
export function prepareKeySync(
  entry: AnyKeyDescriptor,
  key: unknown,
  usage: "encrypt" | "decrypt",
): {
  runtime: KeyObject | Uint8Array;
  resolved: CryptoKey | KeyObject | Uint8Array;
} {
  const privateExpected = usage === "decrypt";
  if (entry.secret && key instanceof Uint8Array) {
    return { runtime: key, resolved: key };
  }

  if (isPlainObject(key)) {
    const normalized = Object.assign(Object.create(null), key) as JWK;
    if (normalized.ext !== undefined && typeof normalized.ext !== "boolean") {
      throw new TypeError('"ext" (Extractable) Parameter must be a boolean');
    }
    if (normalized.key_ops !== undefined) {
      const ops = Array.isArray(normalized.key_ops)
        ? [...normalized.key_ops]
        : undefined;
      if (
        !ops ||
        ops.some((op) => typeof op !== "string") ||
        new Set(ops).size !== ops.length
      ) {
        throw new TypeError(
          '"key_ops" (Key Operations) Parameter must be an array of unique strings',
        );
      }
      normalized.key_ops = ops;
    }
    if (typeof normalized.kty !== "string") {
      throw new TypeError(
        entry.secret
          ? formatInvalidKey(
              entry.alg,
              key,
              "CryptoKey",
              "KeyObject",
              "JSON Web Key",
              "Uint8Array",
            )
          : formatInvalidKey(
              entry.alg,
              key,
              "CryptoKey",
              "KeyObject",
              "JSON Web Key",
            ),
      );
    }
    const validJwk = entry.secret
      ? normalized.kty === "oct" && typeof normalized.k === "string"
      : normalized.kty !== "oct" &&
        (privateExpected
          ? (normalized.kty === "AKP" && typeof normalized.priv === "string") ||
            typeof normalized.d === "string"
          : normalized.d === undefined && normalized.priv === undefined);
    if (!validJwk) {
      throw new TypeError(
        entry.secret
          ? 'JSON Web Key for symmetric algorithms must have JWK "kty" (Key Type) equal to "oct" and the JWK "k" (Key Value) present'
          : `JSON Web Key for this operation must be a ${privateExpected ? "private" : "public"} JWK`,
      );
    }
    if (normalized.use !== undefined && normalized.use !== "enc") {
      throw new TypeError(
        'Invalid key for this operation, its "use" must be "enc" when present',
      );
    }
    if (normalized.alg !== undefined && normalized.alg !== entry.alg) {
      throw new TypeError(
        `Invalid key for this operation, its "alg" must be "${entry.alg}" when present`,
      );
    }
    if (Array.isArray(normalized.key_ops)) {
      const expectedOps = entry.ops[usage === "encrypt" ? 0 : 1];
      if (typeof expectedOps === "string") {
        if (!normalized.key_ops.includes(expectedOps)) {
          throw new TypeError(
            `Invalid key for this operation, its "key_ops" must include "${expectedOps}" when present`,
          );
        }
      } else if (
        expectedOps &&
        !expectedOps.some((op) => normalized.key_ops?.includes(op))
      ) {
        throw new TypeError(
          `Invalid key for this operation, its "key_ops" must include ${expectedOps.map((op) => `"${op}"`).join(" or ")} when present`,
        );
      }
    }
    if (normalized.kty === "oct" && typeof normalized.k === "string") {
      const bytes = decodeBase64url(normalized.k);
      return { runtime: bytes, resolved: bytes };
    }
    if (normalized.kty === "RSA" && normalized.oth !== undefined) {
      throw new JOSENotSupported(
        'RSA JWK "oth" (Other Primes Info) Parameter value is not supported',
      );
    }
    if (
      !entry.kty.includes(normalized.kty) ||
      (normalized.kty === "OKP" && normalized.crv !== "X25519")
    ) {
      throw new JOSENotSupported(
        'Invalid or unsupported JWK "alg" (Algorithm) Parameter value',
      );
    }
    if (
      normalized.kty === "EC" &&
      normalized.crv !== "P-256" &&
      normalized.crv !== "P-384" &&
      normalized.crv !== "P-521"
    ) {
      throw new JOSENotSupported(
        "ECDH with the provided key is not allowed or not supported by your javascript runtime",
      );
    }
    if (!Object.isFrozen(key)) {
      if (Array.isArray(key.key_ops)) {
        Object.freeze(key.key_ops);
      }
      Object.freeze(key);
    }
    const existingByAlg = jwkKeyCache.get(key);
    if (existingByAlg?.[entry.alg]) {
      const cachedKo = existingByAlg[entry.alg];
      validateKeyObject(entry, cachedKo);
      return { runtime: cachedKo, resolved: cachedKo };
    }
    const cleanJwk: NodeJsonWebKey = { ...normalized };
    delete cleanJwk.alg;
    delete cleanJwk.use;
    delete cleanJwk.key_ops;
    delete cleanJwk.ext;
    const imported = privateExpected
      ? createPrivateKey({ key: cleanJwk, format: "jwk" })
      : createPublicKey({ key: cleanJwk, format: "jwk" });
    validateKeyObject(entry, imported);
    if (existingByAlg) {
      existingByAlg[entry.alg] = imported;
    } else {
      jwkKeyCache.set(key, { [entry.alg]: imported });
    }
    return { runtime: imported, resolved: imported };
  }

  if (!isCryptoKey(key) && !isKeyObject(key)) {
    throw new TypeError(
      entry.secret
        ? formatInvalidKey(
            entry.alg,
            key,
            "CryptoKey",
            "KeyObject",
            "JSON Web Key",
            "Uint8Array",
          )
        : formatInvalidKey(
            entry.alg,
            key,
            "CryptoKey",
            "KeyObject",
            "JSON Web Key",
          ),
    );
  }

  const tagName =
    (key as { [Symbol.toStringTag]?: string })[Symbol.toStringTag] ??
    (isCryptoKey(key) ? "CryptoKey" : "KeyObject");
  if (entry.secret) {
    if (key.type !== "secret") {
      throw new TypeError(
        `${tagName} instances for symmetric algorithms must be of type "secret"`,
      );
    }
  } else {
    if (key.type === "secret") {
      throw new TypeError(
        `${tagName} instances for asymmetric algorithms must not be of type "secret"`,
      );
    }
    const expectedType = privateExpected ? "private" : "public";
    if (
      (key.type === "public" || key.type === "private") &&
      key.type !== expectedType
    ) {
      const operation = usage === "encrypt" ? "encryption" : "decryption";
      throw new TypeError(
        `${tagName} instances for asymmetric algorithm ${operation} must be of type "${expectedType}"`,
      );
    }
  }

  if (isCryptoKey(key)) {
    validateCryptoKeyMetadata(entry, key, usage);
    if (!key.extractable) {
      throw new TypeError(
        "Non-extractable CryptoKey is not supported in synchronous JWE operations; pass a KeyObject or use the async API",
      );
    }
    const ko = KeyObject.from(key);
    if (ko.type === "secret") {
      return { runtime: new Uint8Array(ko.export()), resolved: key };
    }
    return { runtime: ko, resolved: key };
  }

  if (key.type === "secret") {
    return {
      runtime: key,
      get resolved() {
        return new Uint8Array(key.export());
      },
    };
  }
  validateKeyObject(entry, key);
  return { runtime: key, resolved: key };
}

/**
 * Validates and prepares a JWE key for asynchronous operations, supporting non-extractable `CryptoKey`s.
 * @param entry - JWE algorithm or content encryption descriptor.
 * @param key - Caller-supplied key or secret.
 * @param usage - Intended cryptographic operation (`"encrypt"` or `"decrypt"`).
 * @returns Prepared runtime key (`KeyObject`, `Uint8Array`, or non-extractable `CryptoKey`) and resolved key.
 */
export function prepareKey(
  entry: AnyKeyDescriptor,
  key: unknown,
  usage: "encrypt" | "decrypt",
): {
  runtime: CryptoKey | KeyObject | Uint8Array;
  resolved: CryptoKey | KeyObject | Uint8Array;
} {
  try {
    return prepareKeySync(entry, key, usage);
  } catch (error) {
    if (
      error instanceof TypeError &&
      error.message.startsWith("Non-extractable CryptoKey is not supported") &&
      isCryptoKey(key)
    ) {
      return { runtime: key, resolved: key };
    }
    throw error;
  }
}
