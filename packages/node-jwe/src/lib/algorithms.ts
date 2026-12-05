import { JOSENotSupported } from "../errors.js";

/**
 * Shared fields on all supported JWE Key Management (`"alg"`) descriptors.
 */
export interface JweAlgorithmBaseDescriptor {
  alg: string;
  kty: readonly string[];
  secret: boolean;
  subtle: {
    name: string;
    hash?: string;
    length?: number;
  };
  ops: readonly [
    encrypt: string | readonly string[] | undefined,
    decrypt: string | readonly string[] | undefined,
  ];
}

/**
 * Discriminated union descriptor for a supported JWE Key Management (`"alg"`) algorithm.
 */
export type JweAlgorithmDescriptor =
  | (JweAlgorithmBaseDescriptor & { family: "dir" })
  | (JweAlgorithmBaseDescriptor & {
      family: "RSA-OAEP";
      subtle: {
        name: "RSA-OAEP";
        hash: "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512";
      };
      oaepHash: "sha1" | "sha256" | "sha384" | "sha512";
    })
  | (JweAlgorithmBaseDescriptor & {
      family: "ECDH";
      kwBits?: 128 | 192 | 256;
    })
  | (JweAlgorithmBaseDescriptor & {
      family: "AES-KW";
      kwBits: 128 | 192 | 256;
    })
  | (JweAlgorithmBaseDescriptor & {
      family: "AES-GCMKW";
      kwBits: 128 | 192 | 256;
    })
  | (JweAlgorithmBaseDescriptor & {
      family: "PBKDF2";
      subtle: {
        name: "PBKDF2";
        hash: "SHA-256" | "SHA-384" | "SHA-512";
      };
      kwBits: 128 | 192 | 256;
      pbkdf2Digest: "sha256" | "sha384" | "sha512";
    });

/**
 * Shared fields on all supported JWE Content Encryption (`"enc"`) descriptors.
 */
export interface JweEncryptionBaseDescriptor {
  alg: string;
  kty: readonly string[];
  secret: true;
  ops: readonly ["encrypt", "decrypt"];
  cekBits: 128 | 192 | 256 | 384 | 512;
  ivBits: 96 | 128;
}

/**
 * Discriminated union descriptor for a supported JWE Content Encryption (`"enc"`) algorithm.
 */
export type JweEncryptionDescriptor =
  | (JweEncryptionBaseDescriptor & {
      cbc: false;
      subtle: { name: "AES-GCM"; length: number };
      cipher: "aes-128-gcm" | "aes-192-gcm" | "aes-256-gcm";
    })
  | (JweEncryptionBaseDescriptor & {
      cbc: true;
      subtle: { name: "AES-CBC"; length: number };
      cipher: "aes-128-cbc" | "aes-192-cbc" | "aes-256-cbc";
      hmacDigest: "sha256" | "sha384" | "sha512";
    });

const OCT_KTY = Object.freeze(["oct"] as const);
const RSA_KTY = Object.freeze(["RSA"] as const);
const ECDH_KTY = Object.freeze(["EC", "OKP"] as const);
const ECDH_SUBTLE = Object.freeze({ name: "ECDH" } as const);
const ENCRYPT_DECRYPT_OPS = Object.freeze(["encrypt", "decrypt"] as const);
const WRAP_UNWRAP_OPS = Object.freeze(["wrapKey", "unwrapKey"] as const);
const DERIVE_BITS_OPS = Object.freeze(["deriveBits", "deriveBits"] as const);
const ECDH_OPS = Object.freeze([undefined, "deriveBits"] as const);
const RSA_OAEP_OPS = Object.freeze([
  Object.freeze(["encrypt", "wrapKey"] as const),
  Object.freeze(["decrypt", "unwrapKey"] as const),
] as const);

/**
 * Builds a frozen `RSA-OAEP` algorithm descriptor.
 * @param alg - JWE `"alg"` identifier.
 * @param hash - WebCrypto `RSA-OAEP` hash name.
 * @param oaepHash - Node `crypto` OAEP hash identifier.
 * @returns Frozen `RSA-OAEP` descriptor.
 */
function rsaOaep(
  alg: string,
  hash: "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512",
  oaepHash: "sha1" | "sha256" | "sha384" | "sha512",
): JweAlgorithmDescriptor {
  return Object.freeze({
    alg,
    family: "RSA-OAEP" as const,
    kty: RSA_KTY,
    secret: false,
    subtle: Object.freeze({ name: "RSA-OAEP" as const, hash }),
    ops: RSA_OAEP_OPS,
    oaepHash,
  });
}

/**
 * Builds a frozen `ECDH-ES` / `ECDH-ES+A*KW` algorithm descriptor.
 * @param alg - JWE `"alg"` identifier.
 * @param kwBits - Optional AES Key Wrap key length in bits.
 * @returns Frozen `ECDH` descriptor.
 */
function ecdh(alg: string, kwBits?: 128 | 192 | 256): JweAlgorithmDescriptor {
  return Object.freeze({
    alg,
    family: "ECDH" as const,
    kty: ECDH_KTY,
    secret: false,
    subtle: ECDH_SUBTLE,
    ops: ECDH_OPS,
    ...(kwBits !== undefined && { kwBits }),
  });
}

/**
 * Builds a frozen `AES-KW` algorithm descriptor.
 * @param alg - JWE `"alg"` identifier.
 * @param kwBits - Key Encryption Key bit length.
 * @returns Frozen `AES-KW` descriptor.
 */
function aesKw(alg: string, kwBits: 128 | 192 | 256): JweAlgorithmDescriptor {
  return Object.freeze({
    alg,
    family: "AES-KW" as const,
    kty: OCT_KTY,
    secret: true,
    subtle: Object.freeze({ name: "AES-KW", length: kwBits }),
    ops: WRAP_UNWRAP_OPS,
    kwBits,
  });
}

/**
 * Builds a frozen `AES-GCMKW` algorithm descriptor.
 * @param alg - JWE `"alg"` identifier.
 * @param kwBits - Key Encryption Key bit length.
 * @returns Frozen `AES-GCMKW` descriptor.
 */
function aesGcmKw(
  alg: string,
  kwBits: 128 | 192 | 256,
): JweAlgorithmDescriptor {
  return Object.freeze({
    alg,
    family: "AES-GCMKW" as const,
    kty: OCT_KTY,
    secret: true,
    subtle: Object.freeze({ name: "AES-GCM", length: kwBits }),
    ops: ENCRYPT_DECRYPT_OPS,
    kwBits,
  });
}

/**
 * Builds a frozen `PBES2` algorithm descriptor.
 * @param alg - JWE `"alg"` identifier.
 * @param kwBits - Derived AES-KW key length in bits.
 * @param hash - WebCrypto `PBKDF2` hash name.
 * @param pbkdf2Digest - Node `crypto` PBKDF2 digest name.
 * @returns Frozen `PBKDF2` descriptor.
 */
function pbes2(
  alg: string,
  kwBits: 128 | 192 | 256,
  hash: "SHA-256" | "SHA-384" | "SHA-512",
  pbkdf2Digest: "sha256" | "sha384" | "sha512",
): JweAlgorithmDescriptor {
  return Object.freeze({
    alg,
    family: "PBKDF2" as const,
    kty: OCT_KTY,
    secret: true,
    subtle: Object.freeze({ name: "PBKDF2" as const, hash }),
    ops: DERIVE_BITS_OPS,
    kwBits,
    pbkdf2Digest,
  });
}

/**
 * Builds a frozen `AES-GCM` content encryption descriptor.
 * @param alg - JWE `"enc"` identifier.
 * @param cekBits - Content Encryption Key length in bits.
 * @param cipher - Node `crypto` cipher name.
 * @returns Frozen `AES-GCM` encryption descriptor.
 */
function aesGcm(
  alg: string,
  cekBits: 128 | 192 | 256,
  cipher: "aes-128-gcm" | "aes-192-gcm" | "aes-256-gcm",
): JweEncryptionDescriptor {
  return Object.freeze({
    alg,
    kty: OCT_KTY,
    secret: true as const,
    subtle: Object.freeze({ name: "AES-GCM" as const, length: cekBits }),
    ops: ENCRYPT_DECRYPT_OPS,
    cekBits,
    ivBits: 96 as const,
    cbc: false as const,
    cipher,
  });
}

/**
 * Builds a frozen `AES-CBC + HMAC-SHA2` content encryption descriptor.
 * @param alg - JWE `"enc"` identifier.
 * @param cekBits - Combined MAC + ENC Content Encryption Key length in bits.
 * @param cipher - Node `crypto` AES-CBC cipher name.
 * @param hmacDigest - Node `crypto` HMAC digest name.
 * @returns Frozen `AES-CBC` encryption descriptor.
 */
function aesCbc(
  alg: string,
  cekBits: 256 | 384 | 512,
  cipher: "aes-128-cbc" | "aes-192-cbc" | "aes-256-cbc",
  hmacDigest: "sha256" | "sha384" | "sha512",
): JweEncryptionDescriptor {
  return Object.freeze({
    alg,
    kty: OCT_KTY,
    secret: true as const,
    subtle: Object.freeze({ name: "AES-CBC" as const, length: cekBits }),
    ops: ENCRYPT_DECRYPT_OPS,
    cekBits,
    ivBits: 128 as const,
    cbc: true as const,
    cipher,
    hmacDigest,
  });
}

const ALGORITHMS: Readonly<Record<string, JweAlgorithmDescriptor | undefined>> =
  Object.freeze(
    Object.assign(
      Object.create(null) as Record<string, JweAlgorithmDescriptor>,
      {
        dir: Object.freeze({
          alg: "dir",
          family: "dir" as const,
          kty: OCT_KTY,
          secret: true,
          subtle: Object.freeze({ name: "AES-GCM" }),
          ops: ENCRYPT_DECRYPT_OPS,
        }),
        "RSA-OAEP": rsaOaep("RSA-OAEP", "SHA-1", "sha1"),
        "RSA-OAEP-256": rsaOaep("RSA-OAEP-256", "SHA-256", "sha256"),
        "RSA-OAEP-384": rsaOaep("RSA-OAEP-384", "SHA-384", "sha384"),
        "RSA-OAEP-512": rsaOaep("RSA-OAEP-512", "SHA-512", "sha512"),
        "ECDH-ES": ecdh("ECDH-ES"),
        "ECDH-ES+A128KW": ecdh("ECDH-ES+A128KW", 128),
        "ECDH-ES+A192KW": ecdh("ECDH-ES+A192KW", 192),
        "ECDH-ES+A256KW": ecdh("ECDH-ES+A256KW", 256),
        A128KW: aesKw("A128KW", 128),
        A192KW: aesKw("A192KW", 192),
        A256KW: aesKw("A256KW", 256),
        A128GCMKW: aesGcmKw("A128GCMKW", 128),
        A192GCMKW: aesGcmKw("A192GCMKW", 192),
        A256GCMKW: aesGcmKw("A256GCMKW", 256),
        "PBES2-HS256+A128KW": pbes2(
          "PBES2-HS256+A128KW",
          128,
          "SHA-256",
          "sha256",
        ),
        "PBES2-HS384+A192KW": pbes2(
          "PBES2-HS384+A192KW",
          192,
          "SHA-384",
          "sha384",
        ),
        "PBES2-HS512+A256KW": pbes2(
          "PBES2-HS512+A256KW",
          256,
          "SHA-512",
          "sha512",
        ),
      },
    ),
  );

const ENCRYPTIONS: Readonly<
  Record<string, JweEncryptionDescriptor | undefined>
> = Object.freeze(
  Object.assign(
    Object.create(null) as Record<string, JweEncryptionDescriptor>,
    {
      A128GCM: aesGcm("A128GCM", 128, "aes-128-gcm"),
      A192GCM: aesGcm("A192GCM", 192, "aes-192-gcm"),
      A256GCM: aesGcm("A256GCM", 256, "aes-256-gcm"),
      "A128CBC-HS256": aesCbc("A128CBC-HS256", 256, "aes-128-cbc", "sha256"),
      "A192CBC-HS384": aesCbc("A192CBC-HS384", 384, "aes-192-cbc", "sha384"),
      "A256CBC-HS512": aesCbc("A256CBC-HS512", 512, "aes-256-cbc", "sha512"),
    },
  ),
);

/**
 * Checks whether a key management algorithm wraps or encrypts a separate CEK.
 * @param entry - JWE key management descriptor.
 * @returns `true` for CEK-transport algorithms (`false` for `"dir"` and `"ECDH-ES"`).
 */
export function isCekTransport(entry: JweAlgorithmDescriptor): boolean {
  return (
    entry.family !== "dir" &&
    !(entry.family === "ECDH" && entry.kwBits === undefined)
  );
}

/**
 * Looks up a JWE `"alg"` identifier without throwing when unsupported.
 * @param alg - Candidate JWE `"alg"` header value.
 * @returns Matching descriptor or `undefined`.
 */
export function tryResolveJweAlgorithm(
  alg: string,
): JweAlgorithmDescriptor | undefined {
  return ALGORITHMS[alg];
}

/**
 * Resolves a JWE `"alg"` identifier to its key management descriptor.
 * @param alg - Candidate JWE `"alg"` header value.
 * @returns Descriptor for the supported JWE key management algorithm.
 */
export function resolveJweAlgorithm(alg: string): JweAlgorithmDescriptor {
  const entry = ALGORITHMS[alg];
  if (entry !== undefined) {
    return entry;
  }
  throw new JOSENotSupported(
    'Invalid or unsupported "alg" (JWE Algorithm) header value',
  );
}

/**
 * Resolves a JWE `"enc"` identifier to its content encryption descriptor.
 * @param enc - Candidate JWE `"enc"` header value.
 * @returns Descriptor for the supported JWE content encryption algorithm.
 */
export function resolveJweEncryption(enc: string): JweEncryptionDescriptor {
  const entry = ENCRYPTIONS[enc];
  if (entry !== undefined) {
    return entry;
  }
  throw new JOSENotSupported(
    'Invalid or unsupported "enc" (JWE Encryption Algorithm) header value',
  );
}
