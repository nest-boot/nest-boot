/* eslint-disable @typescript-eslint/no-deprecated -- Deterministic test vector alignment with jose */
import { createSecretKey, generateKeyPairSync, randomBytes } from "node:crypto";

import * as jose from "jose";

import {
  compactDecrypt,
  compactDecryptSync,
  CompactEncrypt,
  decodeProtectedHeader,
  type JWEContentEncryptionAlgorithm,
  type JWEKeyManagementAlgorithm,
  type JWK,
  type KeyInput,
} from "../../src/index.js";

const encoder = new TextEncoder();

const ENCS: readonly JWEContentEncryptionAlgorithm[] = [
  "A128GCM",
  "A192GCM",
  "A256GCM",
  "A128CBC-HS256",
  "A192CBC-HS384",
  "A256CBC-HS512",
];

/**
 * Returns the Content Encryption Key byte length for a supported JWE `"enc"` algorithm.
 * @param enc - JWE content encryption algorithm identifier.
 * @returns CEK length in bytes.
 */
function cekByteLength(enc: JWEContentEncryptionAlgorithm): number {
  switch (enc) {
    case "A128GCM":
      return 16;
    case "A192GCM":
      return 24;
    case "A256GCM":
    case "A128CBC-HS256":
      return 32;
    case "A192CBC-HS384":
      return 48;
    default:
      return 64;
  }
}

/**
 * Returns the Initialization Vector byte length for a supported JWE `"enc"` algorithm.
 * @param enc - JWE content encryption algorithm identifier.
 * @returns IV length in bytes.
 */
function ivByteLength(enc: JWEContentEncryptionAlgorithm): number {
  return enc.endsWith("GCM") ? 12 : 16;
}

describe("node-jwe <-> jose full Compact JWE interoperability", () => {
  const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const p256 = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const p384 = generateKeyPairSync("ec", { namedCurve: "secp384r1" });
  const p521 = generateKeyPairSync("ec", { namedCurve: "secp521r1" });
  const x25519 = generateKeyPairSync("x25519");
  const secret128 = randomBytes(16);
  const secret192 = randomBytes(24);
  const secret256 = randomBytes(32);
  const secret384 = randomBytes(48);
  const secret512 = randomBytes(64);
  const password = encoder.encode("correct-horse-battery-staple");

  const warnings: Error[] = [];
  const onWarning = (warning: Error) => {
    warnings.push(warning);
  };

  beforeAll(() => {
    process.on("warning", onWarning);
  });

  afterAll(() => {
    process.off("warning", onWarning);
    expect(
      warnings.filter((w) => (w as NodeJS.ErrnoException).code === "DEP0204"),
    ).toEqual([]);
  });

  /**
   * Selects matching encryption and decryption keys for an `(alg, enc)` pair.
   * @param alg - JWE key management algorithm.
   * @param enc - JWE content encryption algorithm.
   * @returns Encryption and decryption keys.
   */
  function keysFor(
    alg: JWEKeyManagementAlgorithm,
    enc: JWEContentEncryptionAlgorithm,
  ): { encryptKey: KeyInput; decryptKey: KeyInput } {
    if (alg === "dir") {
      const len = cekByteLength(enc);
      const secret =
        len === 16
          ? secret128
          : len === 24
            ? secret192
            : len === 32
              ? secret256
              : len === 48
                ? secret384
                : secret512;
      return { encryptKey: secret, decryptKey: secret };
    }
    if (alg === "A128KW" || alg === "A128GCMKW") {
      return { encryptKey: secret128, decryptKey: secret128 };
    }
    if (alg === "A192KW" || alg === "A192GCMKW") {
      return { encryptKey: secret192, decryptKey: secret192 };
    }
    if (alg === "A256KW" || alg === "A256GCMKW") {
      return { encryptKey: secret256, decryptKey: secret256 };
    }
    if (alg.startsWith("PBES2")) {
      return { encryptKey: password, decryptKey: password };
    }
    if (alg.startsWith("RSA-OAEP")) {
      return { encryptKey: rsa.publicKey, decryptKey: rsa.privateKey };
    }
    return { encryptKey: p256.publicKey, decryptKey: p256.privateKey };
  }

  const ALGS: readonly JWEKeyManagementAlgorithm[] = [
    "dir",
    "A128KW",
    "A192KW",
    "A256KW",
    "A128GCMKW",
    "A192GCMKW",
    "A256GCMKW",
    "RSA-OAEP",
    "RSA-OAEP-256",
    "RSA-OAEP-384",
    "RSA-OAEP-512",
    "ECDH-ES",
    "ECDH-ES+A128KW",
    "ECDH-ES+A192KW",
    "ECDH-ES+A256KW",
    "PBES2-HS256+A128KW",
    "PBES2-HS384+A192KW",
    "PBES2-HS512+A256KW",
  ];

  it.each(ALGS.flatMap((alg) => ENCS.map((enc) => [alg, enc] as const)))(
    "interoperates bidirectionally with jose for alg=%s, enc=%s",
    async (alg, enc) => {
      const { encryptKey, decryptKey } = keysFor(alg, enc);
      const plaintext = encoder.encode(`payload:${alg}:${enc}`);
      const isPbes2 = alg.startsWith("PBES2");
      const decryptOpts = isPbes2
        ? { keyManagementAlgorithms: [alg] }
        : undefined;

      const nodeSyncBuilder = new CompactEncrypt(plaintext).setProtectedHeader({
        alg,
        enc,
      });
      if (isPbes2) {
        nodeSyncBuilder.setKeyManagementParameters({ p2c: 32 });
      }
      const fromNodeSync = nodeSyncBuilder.encryptSync(encryptKey);

      const joseDecrypted = await jose.compactDecrypt(
        fromNodeSync,
        decryptKey,
        decryptOpts,
      );
      expect(joseDecrypted.plaintext).toEqual(plaintext);
      expect(joseDecrypted.protectedHeader).toMatchObject({ alg, enc });

      const selfSync = compactDecryptSync(
        fromNodeSync,
        decryptKey,
        decryptOpts,
      );
      expect(selfSync.plaintext).toEqual(plaintext);
      expect(selfSync.protectedHeader).toEqual(joseDecrypted.protectedHeader);

      const joseBuilder = new jose.CompactEncrypt(plaintext).setProtectedHeader(
        { alg, enc },
      );
      if (isPbes2) {
        joseBuilder.setKeyManagementParameters({ p2c: 32 });
      }
      const fromJose = await joseBuilder.encrypt(encryptKey);

      const nodeFromJoseSync = compactDecryptSync(
        fromJose,
        decryptKey,
        decryptOpts,
      );
      expect(nodeFromJoseSync.plaintext).toEqual(plaintext);
      expect(nodeFromJoseSync.protectedHeader).toEqual(
        decodeProtectedHeader(fromJose),
      );
    },
  );

  it("delegates async encrypt() and compactDecrypt() cleanly for extractable keys", async () => {
    const shortPlaintext = encoder.encode("hi");
    const token = await new CompactEncrypt(shortPlaintext)
      .setProtectedHeader({ alg: "A128KW", enc: "A128CBC-HS256" })
      .encrypt(secret128);
    const decrypted = await compactDecrypt(token, secret128);
    expect(decrypted.plaintext).toEqual(shortPlaintext);
    expect((await jose.compactDecrypt(token, secret128)).plaintext).toEqual(
      shortPlaintext,
    );
  });

  it.each([
    ["P-256", p256],
    ["P-384", p384],
    ["P-521", p521],
    ["X25519", x25519],
  ] as const)(
    "produces byte-identical ECDH-ES and ECDH-ES+A256KW tokens for %s when deterministic epk/apu/apv/cek/iv are supplied",
    async (_curveName, recipient) => {
      const plaintext = encoder.encode("deterministic-ecdh-vector");
      const epkPair =
        recipient.publicKey.asymmetricKeyType === "x25519"
          ? generateKeyPairSync("x25519")
          : generateKeyPairSync("ec", {
              namedCurve:
                recipient.publicKey.asymmetricKeyDetails?.namedCurve ??
                "prime256v1",
            });
      const apu = encoder.encode("Alice");
      const apv = encoder.encode("Bob");
      const iv = new Uint8Array(12).fill(7);
      const cek = new Uint8Array(32).fill(9);

      const directNode = new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES", enc: "A256GCM" })
        .setKeyManagementParameters({ epk: epkPair.privateKey, apu, apv })
        .setInitializationVector(iv)
        .encryptSync(recipient.publicKey);
      const directJose = await new jose.CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES", enc: "A256GCM" })
        .setKeyManagementParameters({ epk: epkPair.privateKey, apu, apv })
        .setInitializationVector(iv)
        .encrypt(recipient.publicKey);
      expect(directNode).toBe(directJose);
      expect(
        compactDecryptSync(directJose, recipient.privateKey).plaintext,
      ).toEqual(plaintext);

      const kwNode = new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES+A256KW", enc: "A256GCM" })
        .setKeyManagementParameters({ epk: epkPair.privateKey, apu, apv })
        .setContentEncryptionKey(cek)
        .setInitializationVector(iv)
        .encryptSync(recipient.publicKey);
      const kwJose = await new jose.CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES+A256KW", enc: "A256GCM" })
        .setKeyManagementParameters({ epk: epkPair.privateKey, apu, apv })
        .setContentEncryptionKey(cek)
        .setInitializationVector(iv)
        .encrypt(recipient.publicKey);
      expect(kwNode).toBe(kwJose);
      expect(
        compactDecryptSync(kwJose, recipient.privateKey).plaintext,
      ).toEqual(plaintext);
    },
  );

  it("produces byte-identical deterministic tokens for dir, AES-KW, AES-GCMKW, and PBES2", async () => {
    const plaintext = encoder.encode("It’s a dangerous business, Frodo.");
    const iv12 = new Uint8Array(12).fill(1);
    const iv16 = new Uint8Array(16).fill(2);
    const wrapIv = new Uint8Array(12).fill(3);
    const p2s = new Uint8Array(16).fill(4);
    const cek32 = new Uint8Array(32).fill(5);

    for (const enc of ENCS) {
      const iv = ivByteLength(enc) === 12 ? iv12 : iv16;
      const cek = new Uint8Array(cekByteLength(enc)).fill(6);

      const dirNode = new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc })
        .setInitializationVector(iv)
        .encryptSync(cek);
      const dirJose = await new jose.CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc })
        .setInitializationVector(iv)
        .encrypt(cek);
      expect(dirNode).toBe(dirJose);
    }

    const kwNode = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "A256KW", enc: "A256GCM" })
      .setContentEncryptionKey(cek32)
      .setInitializationVector(iv12)
      .encryptSync(secret256);
    const kwJose = await new jose.CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "A256KW", enc: "A256GCM" })
      .setContentEncryptionKey(cek32)
      .setInitializationVector(iv12)
      .encrypt(secret256);
    expect(kwNode).toBe(kwJose);

    const gcmKwNode = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "A128GCMKW", enc: "A256GCM" })
      .setKeyManagementParameters({ iv: wrapIv })
      .setContentEncryptionKey(cek32)
      .setInitializationVector(iv12)
      .encryptSync(secret128);
    const gcmKwJose = await new jose.CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "A128GCMKW", enc: "A256GCM" })
      .setKeyManagementParameters({ iv: wrapIv })
      .setContentEncryptionKey(cek32)
      .setInitializationVector(iv12)
      .encrypt(secret128);
    expect(gcmKwNode).toBe(gcmKwJose);

    const pbesNode = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "PBES2-HS256+A128KW", enc: "A256GCM" })
      .setKeyManagementParameters({ p2c: 64, p2s })
      .setContentEncryptionKey(cek32)
      .setInitializationVector(iv12)
      .encryptSync(password);
    const pbesJose = await new jose.CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "PBES2-HS256+A128KW", enc: "A256GCM" })
      .setKeyManagementParameters({ p2c: 64, p2s })
      .setContentEncryptionKey(cek32)
      .setInitializationVector(iv12)
      .encrypt(password);
    expect(pbesNode).toBe(pbesJose);
  });

  it("supports KeyObject, JWK (with caching), extractable CryptoKey, and non-extractable CryptoKey across all families", async () => {
    const plaintext = encoder.encode("all-key-representations");

    // 1. Secret KeyObject (GCM + CBC-HMAC)
    const secretKo = createSecretKey(secret256);
    const koToken = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
      .encryptSync(secretKo);
    const koResolved = compactDecryptSync(koToken, () => secretKo);
    expect(koResolved.plaintext).toEqual(plaintext);
    expect(koResolved.key).toEqual(new Uint8Array(secret256));

    const koCbcToken = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "dir", enc: "A128CBC-HS256" })
      .encryptSync(secretKo);
    expect(compactDecryptSync(koCbcToken, secretKo).plaintext).toEqual(
      plaintext,
    );

    const koKwToken = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "A256KW", enc: "A128GCM" })
      .encryptSync(secretKo);
    expect(compactDecryptSync(koKwToken, secretKo).plaintext).toEqual(
      plaintext,
    );

    const koPbesToken = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "PBES2-HS256+A128KW", enc: "A128GCM" })
      .setKeyManagementParameters({ p2c: 16 })
      .encryptSync(secretKo);
    expect(
      compactDecryptSync(koPbesToken, secretKo, {
        keyManagementAlgorithms: ["PBES2-HS256+A128KW"],
      }).plaintext,
    ).toEqual(plaintext);

    // 2. Symmetric oct JWK + Asymmetric RSA/EC/OKP JWKs (testing cache hits across multiple algs)
    const octJwk: JWK = {
      kty: "oct",
      k: secret256.toString("base64url"),
      use: "enc",
      key_ops: ["encrypt", "decrypt"],
    };
    const octToken = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
      .encryptSync(octJwk);
    expect(compactDecryptSync(octToken, octJwk).plaintext).toEqual(plaintext);

    const rsaPubJwk: JWK = rsa.publicKey.export({ format: "jwk" });
    rsaPubJwk.key_ops = ["wrapKey"];
    const rsaPrivJwk: JWK = rsa.privateKey.export({ format: "jwk" });
    rsaPrivJwk.key_ops = ["unwrapKey"];
    const rsaT1 = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
      .encryptSync(rsaPubJwk);
    const rsaT2 = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "RSA-OAEP-384", enc: "A128GCM" })
      .encryptSync(rsaPubJwk);
    const rsaT3 = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
      .encryptSync(rsaPubJwk);
    expect(Object.isFrozen(rsaPubJwk)).toBe(true);
    expect(Object.isFrozen(rsaPubJwk.key_ops)).toBe(true);
    expect(compactDecryptSync(rsaT1, rsaPrivJwk).plaintext).toEqual(plaintext);
    expect(compactDecryptSync(rsaT2, rsaPrivJwk).plaintext).toEqual(plaintext);
    expect(compactDecryptSync(rsaT3, rsaPrivJwk).plaintext).toEqual(plaintext);

    // Reuse module-scoped RSA keypair converted to WebCrypto CryptoKeys (no redundant RSA Miller-Rabin keygen)
    const extRsaPub = rsa.publicKey.toCryptoKey(
      { name: "RSA-OAEP", hash: "SHA-256" },
      true,
      ["encrypt"],
    ) as unknown as CryptoKey;
    const extRsaPriv = rsa.privateKey.toCryptoKey(
      { name: "RSA-OAEP", hash: "SHA-256" },
      true,
      ["decrypt"],
    ) as unknown as CryptoKey;
    const subtlePubJwk: JWK = await crypto.subtle.exportKey("jwk", extRsaPub);
    const subtlePrivJwk: JWK = await crypto.subtle.exportKey("jwk", extRsaPriv);
    expect(subtlePubJwk.key_ops).toEqual(["encrypt"]);
    expect(subtlePrivJwk.key_ops).toEqual(["decrypt"]);
    const subtleRsaToken = await new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
      .encrypt(subtlePubJwk);
    expect(
      (await compactDecrypt(subtleRsaToken, subtlePrivJwk)).plaintext,
    ).toEqual(plaintext);

    const invalidRsaOpJwk: JWK = {
      ...rsa.publicKey.export({ format: "jwk" }),
      key_ops: ["sign"],
    };
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
        .encryptSync(invalidRsaOpJwk),
    ).toThrow(
      'Invalid key for this operation, its "key_ops" must include "encrypt" or "wrapKey" when present',
    );

    const xPubJwk: JWK = x25519.publicKey.export({ format: "jwk" });
    const xPrivJwk: JWK = x25519.privateKey.export({ format: "jwk" });
    const xToken = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "ECDH-ES", enc: "A128GCM" })
      .encryptSync(xPubJwk);
    expect(compactDecryptSync(xToken, xPrivJwk).plaintext).toEqual(plaintext);

    // 3. Extractable CryptoKeys (sync + async)
    const extGcmKey = await crypto.subtle.importKey(
      "raw",
      secret128,
      "AES-GCM",
      true,
      ["encrypt", "decrypt"],
    );

    const extGcmJwe = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
      .encryptSync(extGcmKey);
    const extGcmRes = compactDecryptSync(extGcmJwe, () => extGcmKey);
    expect(extGcmRes.plaintext).toEqual(plaintext);
    expect(extGcmRes.key).toBe(extGcmKey);

    const extRsaJwe = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
      .encryptSync(extRsaPub);
    expect(compactDecryptSync(extRsaJwe, extRsaPriv).plaintext).toEqual(
      plaintext,
    );

    // 4. Non-extractable CryptoKeys across all families in async API (including zip + explicit IV)
    const nonExtGcm = await jose.generateSecret("A128GCM");
    const nonExtKw = await jose.generateSecret("A128KW");
    const nonExtGcmKw = await jose.generateSecret("A128GCMKW");
    const nonExtPbkdf2 = await crypto.subtle.importKey(
      "raw",
      password,
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const nonExtRsaPub = rsa.publicKey.toCryptoKey(
      { name: "RSA-OAEP", hash: "SHA-256" },
      false,
      ["encrypt"],
    ) as unknown as CryptoKey;
    const nonExtRsaPriv = rsa.privateKey.toCryptoKey(
      { name: "RSA-OAEP", hash: "SHA-256" },
      false,
      ["decrypt"],
    ) as unknown as CryptoKey;
    const nonExtP384 = await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-384" },
      false,
      ["deriveBits"],
    );
    const nonExtX25519 = await crypto.subtle.generateKey(
      { name: "X25519" },
      false,
      ["deriveBits"],
    );

    // dir + zip + explicit IV
    const dirNonExt = await new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "dir", enc: "A128GCM", zip: "DEF" })
      .setInitializationVector(new Uint8Array(12).fill(8))
      .encrypt(nonExtGcm);
    const dirNonExtDec = await compactDecrypt(dirNonExt, async () => nonExtGcm);
    expect(dirNonExtDec.plaintext).toEqual(plaintext);
    expect(dirNonExtDec.key).toBe(nonExtGcm);

    // A128KW
    const kwNonExt = await new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "A128KW", enc: "A256GCM" })
      .encrypt(nonExtKw);
    expect((await compactDecrypt(kwNonExt, nonExtKw)).plaintext).toEqual(
      plaintext,
    );

    // A128GCMKW
    const gcmKwNonExt = await new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "A128GCMKW", enc: "A128GCM" })
      .encrypt(nonExtGcmKw);
    expect((await compactDecrypt(gcmKwNonExt, nonExtGcmKw)).plaintext).toEqual(
      plaintext,
    );

    // PBES2
    const pbkdf2NonExt = await new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "PBES2-HS256+A128KW", enc: "A128GCM" })
      .setKeyManagementParameters({ p2c: 32 })
      .encrypt(nonExtPbkdf2);
    expect(
      (
        await compactDecrypt(pbkdf2NonExt, nonExtPbkdf2, {
          keyManagementAlgorithms: ["PBES2-HS256+A128KW"],
        })
      ).plaintext,
    ).toEqual(plaintext);

    // RSA-OAEP-256 (non-extractable publicKey & non-extractable privateKey)
    const rsaNonExt = await new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
      .encrypt(nonExtRsaPub);
    expect((await compactDecrypt(rsaNonExt, rsa.privateKey)).plaintext).toEqual(
      plaintext,
    );
    expect((await compactDecrypt(rsaNonExt, nonExtRsaPriv)).plaintext).toEqual(
      plaintext,
    );

    // ECDH-ES & ECDH-ES+A128KW with non-extractable recipient & non-extractable epk
    for (const [recipientPair, recipientKo] of [
      [nonExtP384, p384],
      [nonExtX25519, x25519],
    ] as const) {
      const nonExtPubFromKo = await crypto.subtle.importKey(
        "jwk",
        recipientKo.publicKey.export({ format: "jwk" }),
        recipientPair.privateKey.algorithm,
        false,
        [],
      );
      const nonExtPubFromPair = await crypto.subtle.importKey(
        "jwk",
        await crypto.subtle.exportKey("jwk", recipientPair.publicKey),
        recipientPair.privateKey.algorithm,
        false,
        [],
      );
      const jweAutoEpk = await new CompactEncrypt(plaintext)
        .setProtectedHeader({
          alg: "ECDH-ES+A128KW",
          enc: "A128GCM",
          zip: "DEF",
        })
        .setKeyManagementParameters({
          apu: encoder.encode("u"),
          apv: encoder.encode("v"),
        })
        .encrypt(nonExtPubFromPair);
      expect(
        (await compactDecrypt(jweAutoEpk, recipientPair.privateKey)).plaintext,
      ).toEqual(plaintext);

      const jweAutoEpkKo = await new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES+A128KW", enc: "A128GCM" })
        .encrypt(nonExtPubFromKo);
      expect(
        (await compactDecrypt(jweAutoEpkKo, recipientKo.privateKey)).plaintext,
      ).toEqual(plaintext);

      // KeyObject recipient + non-extractable epk AND KeyObject epk with non-extractable recipient
      const jweNonExtEpk = await new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES", enc: "A128GCM" })
        .setKeyManagementParameters({ epk: recipientPair.privateKey })
        .encrypt(recipientKo.publicKey);
      expect(
        (await compactDecrypt(jweNonExtEpk, recipientKo.privateKey)).plaintext,
      ).toEqual(plaintext);

      const jweKoEpk = await new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES", enc: "A128GCM" })
        .setKeyManagementParameters({ epk: recipientKo.privateKey })
        .encrypt(nonExtPubFromPair);
      expect(
        (await compactDecrypt(jweKoEpk, recipientPair.privateKey)).plaintext,
      ).toEqual(plaintext);
    }

    // Also verify P-256 & P-521 KeyObject recipient conversion when non-extractable epk is passed
    for (const [curve, koPair] of [
      ["P-256", p256],
      ["P-521", p521],
    ] as const) {
      const epk = (
        await crypto.subtle.generateKey(
          { name: "ECDH", namedCurve: curve },
          false,
          ["deriveBits"],
        )
      ).privateKey;
      const jwe = await new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES+A128KW", enc: "A128GCM" })
        .setKeyManagementParameters({ epk })
        .encrypt(koPair.publicKey);
      expect(
        (
          await compactDecrypt(jwe, async (_hdr, token) => {
            expect(Object.keys(token).sort()).toEqual([
              "ciphertext",
              "encrypted_key",
              "iv",
              "protected",
              "tag",
            ]);
            return koPair.privateKey;
          })
        ).plaintext,
      ).toEqual(plaintext);
    }
  });
});
