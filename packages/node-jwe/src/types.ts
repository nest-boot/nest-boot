import type { KeyObject } from "node:crypto";

/**
 * JWE `"alg"` (Algorithm) Header Parameter values supported by `node-jwe`.
 */
export type JWEKeyManagementAlgorithm =
  | "dir"
  | "A128KW"
  | "A192KW"
  | "A256KW"
  | "A128GCMKW"
  | "A192GCMKW"
  | "A256GCMKW"
  | "ECDH-ES"
  | "ECDH-ES+A128KW"
  | "ECDH-ES+A192KW"
  | "ECDH-ES+A256KW"
  | "RSA-OAEP"
  | "RSA-OAEP-256"
  | "RSA-OAEP-384"
  | "RSA-OAEP-512"
  | "PBES2-HS256+A128KW"
  | "PBES2-HS384+A192KW"
  | "PBES2-HS512+A256KW"
  | (string & {});

/**
 * JWE `"enc"` (Encryption Algorithm) Header Parameter values supported by `node-jwe`.
 */
export type JWEContentEncryptionAlgorithm =
  | "A128CBC-HS256"
  | "A192CBC-HS384"
  | "A256CBC-HS512"
  | "A128GCM"
  | "A192GCM"
  | "A256GCM"
  | (string & {});

/**
 * JWK `"kty"` (Key Type) Parameter values supported by `node-jwe`.
 */
export type JWKKeyType = "EC" | "RSA" | "OKP" | "AKP" | "oct" | (string & {});

/**
 * JSON Web Key (RFC 7517) representation accepted by JWE operations.
 * Declared as a type alias rather than an interface so that it satisfies the
 * implicit index signature of `JsonWebKey` from `@types/node` and `lib.dom`.
 */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- Type alias provides implicit index signature compatibility with WebCrypto JsonWebKey
export type JWK = {
  /** JWK `"kty"` (Key Type) Parameter. */
  kty?: JWKKeyType;
  /** JWK `"alg"` (Algorithm) Parameter. */
  alg?: JWEKeyManagementAlgorithm | JWEContentEncryptionAlgorithm;
  /** JWK `"key_ops"` (Key Operations) Parameter. */
  key_ops?: string[];
  /** JWK `"ext"` (Extractable) Parameter. */
  ext?: boolean;
  /** JWK `"use"` (Public Key Use) Parameter. */
  use?: "sig" | "enc" | (string & {});
  /** JWK `"x5c"` (X.509 Certificate Chain) Parameter. */
  x5c?: string[];
  /** JWK `"x5t"` (X.509 Certificate SHA-1 Thumbprint) Parameter. */
  x5t?: string;
  /** JWK `"x5t#S256"` (X.509 Certificate SHA-256 Thumbprint) Parameter. */
  "x5t#S256"?: string;
  /** JWK `"x5u"` (X.509 URL) Parameter. */
  x5u?: string;
  /** JWK `"kid"` (Key ID) Parameter. */
  kid?: string;
  /** EC or OKP `"crv"` (Curve) Parameter. */
  crv?: string;
  /** Private exponent or ECC/OKP private key parameter. */
  d?: string;
  /** Private RSA `"dp"` (First Factor CRT Exponent) Parameter. */
  dp?: string;
  /** Private RSA `"dq"` (Second Factor CRT Exponent) Parameter. */
  dq?: string;
  /** RSA `"e"` (Exponent) Parameter. */
  e?: string;
  /** Oct `"k"` (Key Value) Parameter. */
  k?: string;
  /** RSA `"n"` (Modulus) Parameter. */
  n?: string;
  /** Private RSA `"p"` (First Prime Factor) Parameter. */
  p?: string;
  /** Private RSA `"q"` (Second Prime Factor) Parameter. */
  q?: string;
  /** Private RSA `"qi"` (First CRT Coefficient) Parameter. */
  qi?: string;
  /** EC X coordinate or OKP public key parameter. */
  x?: string;
  /** EC Y coordinate parameter. */
  y?: string;
  /** AKP public key parameter. */
  pub?: string;
  /** AKP private key parameter. */
  priv?: string;
  /** Multi-prime RSA `"oth"` (Other Primes Info) Parameter (unsupported). */
  oth?: {
    d?: string;
    r?: string;
    t?: string;
  }[];
};

/**
 * Key or secret input accepted by JWE encrypt and decrypt operations.
 */
export type KeyInput = CryptoKey | KeyObject | JWK | Uint8Array;

/**
 * Header parameters common to JOSE structures.
 */
export interface JoseHeaderParameters {
  /** `"kid"` (Key ID) Header Parameter. */
  kid?: string;
  /** `"x5t"` (X.509 Certificate SHA-1 Thumbprint) Header Parameter. */
  x5t?: string;
  /** `"x5c"` (X.509 Certificate Chain) Header Parameter. */
  x5c?: string[];
  /** `"x5u"` (X.509 URL) Header Parameter. */
  x5u?: string;
  /** `"jku"` (JWK Set URL) Header Parameter. */
  jku?: string;
  /** `"jwk"` (JSON Web Key) public header parameter. */
  jwk?: Omit<JWK, "d" | "dp" | "dq" | "k" | "p" | "q" | "qi" | "priv" | "oth">;
  /** `"typ"` (Type) Header Parameter. */
  typ?: string;
  /** `"cty"` (Content Type) Header Parameter. */
  cty?: string;
}

/**
 * Recognized JWE Header Parameters, plus arbitrary extension members.
 */
export interface JWEHeaderParameters extends JoseHeaderParameters {
  /** JWE `"alg"` (Algorithm) Header Parameter. */
  alg?: JWEKeyManagementAlgorithm;
  /** JWE `"enc"` (Encryption Algorithm) Header Parameter. */
  enc?: JWEContentEncryptionAlgorithm;
  /** JWE `"crit"` (Critical) Header Parameter. */
  crit?: string[];
  /** JWE `"zip"` (Compression Algorithm) Header Parameter (`"DEF"`). */
  zip?: "DEF" | (string & {});
  /** Additional header members. */
  [propName: string]: unknown;
}

/**
 * Recognized Compact JWE Protected Header Parameters.
 */
export interface CompactJWEHeaderParameters extends JWEHeaderParameters {
  /** JWE `"alg"` (Algorithm) Header Parameter. */
  alg: JWEKeyManagementAlgorithm;
  /** JWE `"enc"` (Encryption Algorithm) Header Parameter. */
  enc: JWEContentEncryptionAlgorithm;
}

/**
 * Recognized JWE Key Management input parameters for encryption.
 */
export interface JWEKeyManagementHeaderParameters {
  /** ECDH-ES `"apu"` (Agreement PartyUInfo) parameter. */
  apu?: Uint8Array;
  /** ECDH-ES `"apv"` (Agreement PartyVInfo) parameter. */
  apv?: Uint8Array;
  /** PBES2 `"p2c"` (PBES2 Count) iteration count parameter. */
  p2c?: number;
  /** PBES2 `"p2s"` (PBES2 Salt) parameter (intended for deterministic test vectors). */
  p2s?: Uint8Array;
  /** AES-GCMKW `"iv"` parameter (intended for deterministic test vectors). */
  iv?: Uint8Array;
  /** ECDH-ES ephemeral private key (intended for deterministic test vectors). */
  epk?: CryptoKey | KeyObject;
}

/**
 * Flattened JWE JSON Serialization token representation passed to key resolvers.
 */
export interface FlattenedJWE {
  /** Base64URL-encoded Additional Authenticated Data when present. */
  aad?: string;
  /** Base64URL-encoded JWE Ciphertext. */
  ciphertext: string;
  /** Base64URL-encoded JWE Encrypted Key when non-empty. */
  encrypted_key?: string;
  /** Per-recipient unprotected header when present. */
  header?: JWEHeaderParameters;
  /** Base64URL-encoded JWE Initialization Vector when non-empty. */
  iv?: string;
  /** Base64URL-encoded JWE Protected Header when non-empty. */
  protected?: string;
  /** Base64URL-encoded JWE Authentication Tag when non-empty. */
  tag?: string;
  /** Shared unprotected header when present. */
  unprotected?: JWEHeaderParameters;
}

/**
 * Shared `"crit"` (Critical) extension header recognition option.
 */
export interface CritOption {
  /**
   * Map of recognized critical extension header parameter names to whether
   * they must be integrity protected (`true`) or not (`false`).
   */
  crit?: Record<string, boolean>;
}

/**
 * JWE Encryption options.
 */
export type EncryptOptions = CritOption;

/**
 * JWE Decryption options.
 */
export interface DecryptOptions extends CritOption {
  /** Allowed JWE `"alg"` values. PBES2 algorithms require explicit allowlisting. */
  keyManagementAlgorithms?: JWEKeyManagementAlgorithm[];
  /** Allowed JWE `"enc"` values. */
  contentEncryptionAlgorithms?: JWEContentEncryptionAlgorithm[];
  /** Maximum allowed PBES2 `"p2c"` iteration count (defaults to `10000`). */
  maxPBES2Count?: number;
  /** Maximum allowed decompressed byte length when `"zip": "DEF"` is used (defaults to `250000`). */
  maxDecompressedLength?: number;
}

/**
 * Compact JWE decryption result.
 */
export interface CompactDecryptResult {
  /** Decrypted plaintext bytes. */
  plaintext: Uint8Array;
  /** Parsed and authenticated JWE Protected Header. */
  protectedHeader: CompactJWEHeaderParameters;
}

/**
 * Additional resolved key property returned when a key resolver function is used.
 */
export interface ResolvedKey<
  KeyType extends CryptoKey | KeyObject | Uint8Array =
    | CryptoKey
    | KeyObject
    | Uint8Array,
> {
  /** Prepared key resolved from the dynamic key resolver function. */
  key: KeyType;
}

/**
 * Asynchronous or synchronous dynamic key resolution function.
 */
export type GetKeyFunction<
  IProtectedHeader,
  IToken,
  KeyTypes extends KeyInput = KeyInput,
> = (
  protectedHeader: IProtectedHeader,
  token: IToken,
) => Promise<KeyTypes> | KeyTypes;

/**
 * Protected Header parameters returned by `decodeProtectedHeader`.
 */
export type ProtectedHeaderParameters = JWEHeaderParameters;

export type { KeyObject };
