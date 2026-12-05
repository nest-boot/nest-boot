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
  usages: [publicKey: KeyUsage[], privateKey: KeyUsage[]];
  ops: [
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
  usages: [KeyUsage[], KeyUsage[]];
  ops: ["encrypt", "decrypt"];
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

type DistributedOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

const wrapUsages: [KeyUsage[], KeyUsage[]] = [
  ["encrypt", "wrapKey"],
  ["decrypt", "unwrapKey"],
];
const rsaOaepOps: [readonly string[], readonly string[]] = [
  ["encrypt", "wrapKey"],
  ["decrypt", "unwrapKey"],
];
const deriveUsages: [KeyUsage[], KeyUsage[]] = [[], ["deriveBits"]];
const emptyUsages: [KeyUsage[], KeyUsage[]] = [[], []];

const ALGORITHMS: Record<
  string,
  DistributedOmit<JweAlgorithmDescriptor, "alg">
> = {
  dir: {
    family: "dir",
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-GCM" },
    usages: emptyUsages,
    ops: ["encrypt", "decrypt"],
  },
  "RSA-OAEP": {
    family: "RSA-OAEP",
    kty: ["RSA"],
    secret: false,
    subtle: { name: "RSA-OAEP", hash: "SHA-1" },
    usages: wrapUsages,
    ops: rsaOaepOps,
    oaepHash: "sha1",
  },
  "RSA-OAEP-256": {
    family: "RSA-OAEP",
    kty: ["RSA"],
    secret: false,
    subtle: { name: "RSA-OAEP", hash: "SHA-256" },
    usages: wrapUsages,
    ops: rsaOaepOps,
    oaepHash: "sha256",
  },
  "RSA-OAEP-384": {
    family: "RSA-OAEP",
    kty: ["RSA"],
    secret: false,
    subtle: { name: "RSA-OAEP", hash: "SHA-384" },
    usages: wrapUsages,
    ops: rsaOaepOps,
    oaepHash: "sha384",
  },
  "RSA-OAEP-512": {
    family: "RSA-OAEP",
    kty: ["RSA"],
    secret: false,
    subtle: { name: "RSA-OAEP", hash: "SHA-512" },
    usages: wrapUsages,
    ops: rsaOaepOps,
    oaepHash: "sha512",
  },
  "ECDH-ES": {
    family: "ECDH",
    kty: ["EC", "OKP"],
    secret: false,
    subtle: { name: "ECDH" },
    usages: deriveUsages,
    ops: [undefined, "deriveBits"],
  },
  "ECDH-ES+A128KW": {
    family: "ECDH",
    kty: ["EC", "OKP"],
    secret: false,
    subtle: { name: "ECDH" },
    usages: deriveUsages,
    ops: [undefined, "deriveBits"],
    kwBits: 128,
  },
  "ECDH-ES+A192KW": {
    family: "ECDH",
    kty: ["EC", "OKP"],
    secret: false,
    subtle: { name: "ECDH" },
    usages: deriveUsages,
    ops: [undefined, "deriveBits"],
    kwBits: 192,
  },
  "ECDH-ES+A256KW": {
    family: "ECDH",
    kty: ["EC", "OKP"],
    secret: false,
    subtle: { name: "ECDH" },
    usages: deriveUsages,
    ops: [undefined, "deriveBits"],
    kwBits: 256,
  },
  A128KW: {
    family: "AES-KW",
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-KW", length: 128 },
    usages: emptyUsages,
    ops: ["wrapKey", "unwrapKey"],
    kwBits: 128,
  },
  A192KW: {
    family: "AES-KW",
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-KW", length: 192 },
    usages: emptyUsages,
    ops: ["wrapKey", "unwrapKey"],
    kwBits: 192,
  },
  A256KW: {
    family: "AES-KW",
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-KW", length: 256 },
    usages: emptyUsages,
    ops: ["wrapKey", "unwrapKey"],
    kwBits: 256,
  },
  A128GCMKW: {
    family: "AES-GCMKW",
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-GCM", length: 128 },
    usages: emptyUsages,
    ops: ["encrypt", "decrypt"],
    kwBits: 128,
  },
  A192GCMKW: {
    family: "AES-GCMKW",
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-GCM", length: 192 },
    usages: emptyUsages,
    ops: ["encrypt", "decrypt"],
    kwBits: 192,
  },
  A256GCMKW: {
    family: "AES-GCMKW",
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-GCM", length: 256 },
    usages: emptyUsages,
    ops: ["encrypt", "decrypt"],
    kwBits: 256,
  },
  "PBES2-HS256+A128KW": {
    family: "PBKDF2",
    kty: ["oct"],
    secret: true,
    subtle: { name: "PBKDF2" },
    usages: emptyUsages,
    ops: ["deriveBits", "deriveBits"],
    kwBits: 128,
    pbkdf2Digest: "sha256",
  },
  "PBES2-HS384+A192KW": {
    family: "PBKDF2",
    kty: ["oct"],
    secret: true,
    subtle: { name: "PBKDF2" },
    usages: emptyUsages,
    ops: ["deriveBits", "deriveBits"],
    kwBits: 192,
    pbkdf2Digest: "sha384",
  },
  "PBES2-HS512+A256KW": {
    family: "PBKDF2",
    kty: ["oct"],
    secret: true,
    subtle: { name: "PBKDF2" },
    usages: emptyUsages,
    ops: ["deriveBits", "deriveBits"],
    kwBits: 256,
    pbkdf2Digest: "sha512",
  },
};

const ENCRYPTIONS: Record<
  string,
  DistributedOmit<JweEncryptionDescriptor, "alg">
> = {
  A128GCM: {
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-GCM", length: 128 },
    usages: emptyUsages,
    ops: ["encrypt", "decrypt"],
    cekBits: 128,
    ivBits: 96,
    cbc: false,
    cipher: "aes-128-gcm",
  },
  A192GCM: {
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-GCM", length: 192 },
    usages: emptyUsages,
    ops: ["encrypt", "decrypt"],
    cekBits: 192,
    ivBits: 96,
    cbc: false,
    cipher: "aes-192-gcm",
  },
  A256GCM: {
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-GCM", length: 256 },
    usages: emptyUsages,
    ops: ["encrypt", "decrypt"],
    cekBits: 256,
    ivBits: 96,
    cbc: false,
    cipher: "aes-256-gcm",
  },
  "A128CBC-HS256": {
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-CBC", length: 256 },
    usages: emptyUsages,
    ops: ["encrypt", "decrypt"],
    cekBits: 256,
    ivBits: 128,
    cbc: true,
    cipher: "aes-128-cbc",
    hmacDigest: "sha256",
  },
  "A192CBC-HS384": {
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-CBC", length: 384 },
    usages: emptyUsages,
    ops: ["encrypt", "decrypt"],
    cekBits: 384,
    ivBits: 128,
    cbc: true,
    cipher: "aes-192-cbc",
    hmacDigest: "sha384",
  },
  "A256CBC-HS512": {
    kty: ["oct"],
    secret: true,
    subtle: { name: "AES-CBC", length: 512 },
    usages: emptyUsages,
    ops: ["encrypt", "decrypt"],
    cekBits: 512,
    ivBits: 128,
    cbc: true,
    cipher: "aes-256-cbc",
    hmacDigest: "sha512",
  },
};

/**
 * Resolves a JWE `"alg"` identifier to its key management descriptor.
 * @param alg - Candidate JWE `"alg"` header value.
 * @returns Descriptor for the supported JWE key management algorithm.
 */
export function resolveJweAlgorithm(alg: unknown): JweAlgorithmDescriptor {
  if (typeof alg === "string" && Object.hasOwn(ALGORITHMS, alg)) {
    return { ...ALGORITHMS[alg], alg };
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
export function resolveJweEncryption(enc: unknown): JweEncryptionDescriptor {
  if (typeof enc === "string" && Object.hasOwn(ENCRYPTIONS, enc)) {
    return { ...ENCRYPTIONS[enc], alg: enc };
  }
  throw new JOSENotSupported(
    'Invalid or unsupported "enc" (JWE Encryption Algorithm) header value',
  );
}
