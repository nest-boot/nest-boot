import {
  createCipheriv,
  generateKeyPairSync,
  publicEncrypt,
  randomBytes,
} from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import * as jose from "jose";

import * as subpathErrors from "../../src/errors.js";
import {
  compactDecrypt,
  compactDecryptSync,
  CompactEncrypt,
  type CompactJWEHeaderParameters,
  decodeProtectedHeader,
  errors,
} from "../../src/index.js";
import { compactDecrypt as compactDecryptSubpath } from "../../src/jwe/compact/decrypt.js";
import { CompactEncrypt as CompactEncryptSubpath } from "../../src/jwe/compact/encrypt.js";
import { decodeProtectedHeader as decodeProtectedHeaderSubpath } from "../../src/util/decode-protected-header.js";

const encoder = new TextEncoder();
const plaintext = encoder.encode(
  "It’s a dangerous business, Frodo, going out your door.",
);
const secret16 = new Uint8Array(16).fill(1);
const secret32 = new Uint8Array(32).fill(2);
const rsa2048 = generateKeyPairSync("rsa", { modulusLength: 2048 });
const rsa1024 = generateKeyPairSync("rsa", { modulusLength: 1024 });
const secp256k1 = generateKeyPairSync("ec", { namedCurve: "secp256k1" });
const p256 = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const ed25519 = generateKeyPairSync("ed25519");

describe("node-jwe validation, error parity, compression, crit, and subpath exports", () => {
  it("exports matching error hierarchy and subpath entrypoints", () => {
    expect(errors).toEqual(subpathErrors);
    expect(CompactEncrypt).toBe(CompactEncryptSubpath);
    expect(compactDecrypt).toBe(compactDecryptSubpath);
    expect(decodeProtectedHeader).toBe(decodeProtectedHeaderSubpath);

    for (const specifier of [
      "node-jwe",
      "node-jwe/jwe/compact/encrypt",
      "node-jwe/jwe/compact/decrypt",
      "node-jwe/decode/protected_header",
      "node-jwe/errors",
    ]) {
      const resolvedUrl = import.meta.resolve(specifier);
      expect(existsSync(fileURLToPath(resolvedUrl))).toBe(true);
    }

    const generic = new errors.JOSEError("generic");
    expect(generic.code).toBe("ERR_JOSE_GENERIC");
    expect(errors.JOSEError.code).toBe("ERR_JOSE_GENERIC");
    expect(new errors.JOSEAlgNotAllowed("x").code).toBe(
      "ERR_JOSE_ALG_NOT_ALLOWED",
    );
    expect(new errors.JOSENotSupported("x").code).toBe(
      "ERR_JOSE_NOT_SUPPORTED",
    );
    expect(new errors.JWEDecryptionFailed().message).toBe(
      "decryption operation failed",
    );
    expect(new errors.JWEInvalid("x").code).toBe("ERR_JWE_INVALID");
    expect(new errors.JWKInvalid("x").code).toBe("ERR_JWK_INVALID");
    expect(new errors.JWKSNoMatchingKey().message).toBe(
      "no applicable key found in the JSON Web Key Set",
    );
  });

  it("matches jose decodeProtectedHeader validation 1:1", () => {
    const invalidInputs: unknown[] = [
      null,
      undefined,
      123,
      ".",
      "ew..",
      "bnVsbA..",
      "W10..",
      "...",
      "ew....",
      "bnVsbA....",
      "W10....",
      ".....",
      "a.b",
      { protected: null },
      { protected: "ew" },
      { protected: "bnVsbA" },
      { protected: "W10" },
    ];
    for (const input of invalidInputs) {
      expect(() => decodeProtectedHeader(input as string)).toThrow(
        new TypeError("Invalid Token or Protected Header formatting"),
      );
      expect(() => jose.decodeProtectedHeader(input as string)).toThrow(
        new TypeError("Invalid Token or Protected Header formatting"),
      );
    }

    expect(() => decodeProtectedHeader({})).toThrow(
      new TypeError("Token does not contain a Protected Header"),
    );
    expect(decodeProtectedHeader("eyJhbGciOiJIUzI1NiJ9..")).toEqual({
      alg: "HS256",
    });
    expect(decodeProtectedHeader("eyJhbGciOiJIUzI1NiJ9....")).toEqual({
      alg: "HS256",
    });
    expect(
      decodeProtectedHeader({ protected: "eyJhbGciOiJIUzI1NiJ9" }),
    ).toEqual({ alg: "HS256" });
  });

  it("matches jose CompactEncrypt builder and header validation 1:1", async () => {
    for (const bad of [null, undefined, "str", 123, {}, []]) {
      expect(() => new CompactEncrypt(bad as never)).toThrow(
        new TypeError("plaintext must be an instance of Uint8Array"),
      );
    }

    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .setInitializationVector(new Uint8Array(8))
        .encryptSync(secret16),
    ).toThrow("Invalid Initialization Vector length");

    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .encryptSync(secret32),
    ).toThrow(
      "Invalid Content Encryption Key length. Expected 128 bits, got 256 bits",
    );

    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" }),
    ).toThrow("setProtectedHeader can only be called once");

    expect(() =>
      new CompactEncrypt(plaintext)
        .setKeyManagementParameters({})
        .setKeyManagementParameters({}),
    ).toThrow("setKeyManagementParameters can only be called once");

    expect(() =>
      new CompactEncrypt(plaintext)
        .setInitializationVector(new Uint8Array(12))
        .setInitializationVector(new Uint8Array(12)),
    ).toThrow("setInitializationVector can only be called once");

    expect(() =>
      new CompactEncrypt(plaintext)
        .setContentEncryptionKey(secret16)
        .setContentEncryptionKey(secret16),
    ).toThrow("setContentEncryptionKey can only be called once");

    let critReads = 0;
    const lazyOptions = {
      get crit(): Record<string, boolean> {
        critReads++;
        throw new Error("should not read options before header check");
      },
    };
    expect(() =>
      new CompactEncrypt(plaintext).encryptSync(secret16, lazyOptions),
    ).toThrow(errors.JWEInvalid);
    await expect(
      new CompactEncrypt(plaintext).encrypt(secret16, lazyOptions),
    ).rejects.toThrow(
      "either setProtectedHeader, setUnprotectedHeader, or sharedUnprotectedHeader must be called before #encrypt()",
    );
    expect(critReads).toBe(0);

    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .setContentEncryptionKey("bad" as unknown as Uint8Array)
        .encryptSync(secret16),
    ).toThrow("JWE Content Encryption Key must be an instance of Uint8Array");

    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .setInitializationVector("bad" as unknown as Uint8Array)
        .encryptSync(secret16),
    ).toThrow("JWE Initialization Vector must be an instance of Uint8Array");

    for (const badParams of [null, "str", [], new Date(0), 42]) {
      expect(() =>
        new CompactEncrypt(plaintext)
          .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
          .setKeyManagementParameters(badParams as never)
          .encryptSync(secret16),
      ).toThrow("JWE Key Management Parameters must be an object");
    }

    for (const directAlg of ["dir", "ECDH-ES"] as const) {
      expect(() =>
        new CompactEncrypt(plaintext)
          .setProtectedHeader({ alg: directAlg, enc: "A128GCM" })
          .setContentEncryptionKey(secret16)
          .encryptSync(secret16),
      ).toThrow(
        `setContentEncryptionKey cannot be called with JWE "alg" (Algorithm) Header ${directAlg}`,
      );
    }

    // Circular / BigInt header fails JSON.stringify; primitive / array fails isPlainObject
    const circular: Record<string, unknown> = { alg: "dir", enc: "A128GCM" };
    circular.self = circular;
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader(circular as CompactJWEHeaderParameters)
        .encryptSync(secret16),
    ).toThrow("JOSE Header is not valid JSON");

    for (const nonObj of ["str", 123, true, []]) {
      expect(() =>
        new CompactEncrypt(plaintext)
          .setProtectedHeader(nonObj as unknown as CompactJWEHeaderParameters)
          .encryptSync(secret16),
      ).toThrow("JOSE Header is not a JSON object");
    }

    const inherited = Object.create({
      alg: "dir",
      enc: "A128GCM",
    }) as CompactJWEHeaderParameters;
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader(inherited)
        .encryptSync(secret16),
    ).toThrow('JWE "alg" (Algorithm) Header Parameter missing or invalid');

    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir" } as CompactJWEHeaderParameters)
        .encryptSync(secret16),
    ).toThrow(
      'JWE "enc" (Encryption Algorithm) Header Parameter missing or invalid',
    );

    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "UNKNOWN", enc: "A128GCM" })
        .encryptSync(secret16),
    ).toThrow('Invalid or unsupported "alg" (JWE Algorithm) header value');

    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "UNKNOWN" })
        .encryptSync(secret16),
    ).toThrow(
      'Invalid or unsupported "enc" (JWE Encryption Algorithm) header value',
    );
  });

  it("enforces crit extension rules identically on encrypt and decrypt", () => {
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({
          alg: "dir",
          enc: "A128GCM",
          crit: ["ext", "ext"],
          ext: 1,
        })
        .encryptSync(secret16, { crit: { ext: true } }),
    ).toThrow(
      '"crit" (Critical) Header Parameter MUST NOT contain duplicate values',
    );

    for (const badCrit of [[], [""], [123], "ext"]) {
      expect(() =>
        new CompactEncrypt(plaintext)
          .setProtectedHeader({
            alg: "dir",
            enc: "A128GCM",
            crit: badCrit as string[],
          })
          .encryptSync(secret16),
      ).toThrow(
        '"crit" (Critical) Header Parameter MUST be an array of non-empty strings when present',
      );
    }

    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({
          alg: "dir",
          enc: "A128GCM",
          crit: ["ext"],
          ext: true,
        })
        .encryptSync(secret16),
    ).toThrow('Extension Header Parameter "ext" is not recognized');

    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({
          alg: "dir",
          enc: "A128GCM",
          crit: ["ext"],
          ext: () => true,
        })
        .encryptSync(secret16, { crit: { ext: true } }),
    ).toThrow('Extension Header Parameter "ext" is missing');

    const validCritJwe = new CompactEncrypt(plaintext)
      .setProtectedHeader({
        alg: "dir",
        enc: "A128GCM",
        crit: ["ext"],
        ext: "ok",
      })
      .encryptSync(secret16, { crit: { ext: true } });

    expect(() => compactDecryptSync(validCritJwe, secret16)).toThrow(
      errors.JOSENotSupported,
    );
    const ok = compactDecryptSync(validCritJwe, secret16, {
      crit: { ext: true },
    });
    expect(ok.plaintext).toEqual(plaintext);
    expect(ok.protectedHeader.ext).toBe("ok");
  });

  it("enforces zip: DEF compression and maxDecompressedLength bomb limits", async () => {
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM", zip: "gzip" })
        .encryptSync(secret16),
    ).toThrow(
      'Unsupported JWE "zip" (Compression Algorithm) Header Parameter value.',
    );

    const zipped = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "dir", enc: "A128GCM", zip: "DEF" })
      .encryptSync(secret16);

    expect(compactDecryptSync(zipped, secret16).plaintext).toEqual(plaintext);
    expect((await jose.compactDecrypt(zipped, secret16)).plaintext).toEqual(
      plaintext,
    );

    expect(() =>
      compactDecryptSync(zipped, secret16, { maxDecompressedLength: 0 }),
    ).toThrow(
      'JWE "zip" (Compression Algorithm) Header Parameter is not supported.',
    );

    for (const invalidLimit of [-1, 0.5, Number.NaN, -Infinity]) {
      expect(() =>
        compactDecryptSync(zipped, secret16, {
          maxDecompressedLength: invalidLimit,
        }),
      ).toThrow(
        new TypeError(
          "maxDecompressedLength must be 0, a positive safe integer, or Infinity",
        ),
      );
    }

    const large = new Uint8Array(300_000);
    const largeZipped = new CompactEncrypt(large)
      .setProtectedHeader({ alg: "dir", enc: "A128GCM", zip: "DEF" })
      .encryptSync(secret16);

    expect(() => compactDecryptSync(largeZipped, secret16)).toThrow(
      "Decompressed plaintext exceeded the configured limit",
    );
    expect(
      compactDecryptSync(largeZipped, secret16, {
        maxDecompressedLength: Infinity,
      }).plaintext.byteLength,
    ).toBe(300_000);
    expect(
      compactDecryptSync(largeZipped, secret16, {
        maxDecompressedLength: 300_000,
      }).plaintext.byteLength,
    ).toBe(300_000);

    // Valid AEAD tag over invalid raw-deflate payload
    const badIv = randomBytes(12);
    const protB64 = Buffer.from(
      JSON.stringify({ alg: "dir", enc: "A256GCM", zip: "DEF" }),
    ).toString("base64url");
    const cipher = createCipheriv("aes-256-gcm", secret32, badIv, {
      authTagLength: 16,
    });
    cipher.setAAD(Buffer.from(protB64));
    const ct = Buffer.concat([
      cipher.update(new Uint8Array([0x00])),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    const corruptDeflateJwe = [
      protB64,
      "",
      badIv.toString("base64url"),
      ct.toString("base64url"),
      tag.toString("base64url"),
    ].join(".");
    expect(() => compactDecryptSync(corruptDeflateJwe, secret32)).toThrow(
      "Failed to decompress plaintext",
    );
  });

  it("matches jose compactDecrypt format, allowlist, tampering, and Bleichenbacher protections", async () => {
    expect(() => compactDecryptSync(null as never, secret16)).toThrow(
      "Compact JWE must be a string or Uint8Array",
    );
    expect(() => compactDecryptSync("a.b.c", secret16)).toThrow(
      "Invalid Compact JWE",
    );

    // Member decoding order: protected -> ciphertext -> iv -> tag
    for (const [jwe, msg] of [
      ["!..AA.AA.AA", "JWE Protected Header is invalid"],
      ["eyJhbGciOiJkaXIifQ€..AA.AA.AA", "JWE Protected Header is invalid"],
      ["eyJhbGciOiJkaXIifQ+..AA.AA.AA", "JWE Protected Header is invalid"],
      ["e30..AA.!.AA", "Failed to base64url decode the ciphertext"],
      ["e30..!.AA.AA", "Failed to base64url decode the iv"],
      ["e30..AA.AA.!", "Failed to base64url decode the tag"],
    ] as const) {
      expect(() => compactDecryptSync(jwe, secret16)).toThrow(msg);
      await expect(jose.compactDecrypt(jwe, secret16)).rejects.toThrow(msg);
    }

    // Uint8Array JWE input + missing alg / enc in decrypted header
    const noAlg = `${Buffer.from("{}").toString("base64url")}..AA.AA.AA`;
    expect(() => compactDecryptSync(encoder.encode(noAlg), secret16)).toThrow(
      "missing JWE Algorithm (alg) in JWE Header",
    );
    const noEnc = `${Buffer.from('{"alg":"dir"}').toString("base64url")}..AA.AA.AA`;
    expect(() => compactDecryptSync(noEnc, secret16)).toThrow(
      "missing JWE Encryption Algorithm (enc) in JWE Header",
    );

    // Allowlist option validation & enforcement
    const validJwe = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
      .encryptSync(secret16);

    expect(() =>
      compactDecryptSync(validJwe, secret16, {
        keyManagementAlgorithms: "dir" as unknown as string[],
      }),
    ).toThrow('"keyManagementAlgorithms" option must be an array of strings');
    expect(() =>
      compactDecryptSync(validJwe, secret16, {
        contentEncryptionAlgorithms: [123 as unknown as string],
      }),
    ).toThrow(
      '"contentEncryptionAlgorithms" option must be an array of strings',
    );
    expect(() =>
      compactDecryptSync(validJwe, secret16, {
        keyManagementAlgorithms: ["A128KW"],
      }),
    ).toThrow(errors.JOSEAlgNotAllowed);
    expect(() =>
      compactDecryptSync(validJwe, secret16, {
        contentEncryptionAlgorithms: ["A256GCM"],
      }),
    ).toThrow(errors.JOSEAlgNotAllowed);

    // Async Promise returned in compactDecryptSync getKey must throw TypeError
    expect(() =>
      compactDecryptSync(validJwe, (() => Promise.resolve(secret16)) as never),
    ).toThrow(
      "compactDecryptSync key resolver must not return a Promise; use compactDecrypt instead",
    );

    // Unexpected encrypted_key on dir, missing iv, missing tag, wrong iv/cek/tag lengths
    const [p, , ivPart, ctPart, tagPart] = validJwe.split(".");
    expect(() =>
      compactDecryptSync(
        [p, "AQID", ivPart, ctPart, tagPart].join("."),
        secret16,
      ),
    ).toThrow("Encountered unexpected JWE Encrypted Key");
    expect(() =>
      compactDecryptSync([p, "", "", ctPart, tagPart].join("."), secret16),
    ).toThrow("JWE Initialization Vector missing");
    expect(() =>
      compactDecryptSync([p, "", ivPart, ctPart, ""].join("."), secret16),
    ).toThrow("JWE Authentication Tag missing");
    expect(() =>
      compactDecryptSync([p, "", "AQID", ctPart, tagPart].join("."), secret16),
    ).toThrow("Invalid Initialization Vector length");
    expect(() =>
      compactDecryptSync([p, "", ivPart, ctPart, "AQID"].join("."), secret16),
    ).toThrow("Invalid Authentication Tag length");
    expect(() => compactDecryptSync(validJwe, secret32)).toThrow(
      "Invalid Content Encryption Key length. Expected 128 bits, got 256 bits",
    );

    // Non-extractable AES-GCM CryptoKey missing/invalid iv/tag/tampered tag
    const nonExtGcm = await jose.generateSecret("A128GCM");
    const nonExtJwe = await new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
      .encrypt(nonExtGcm);
    const [np, , niv, nct, ntag] = nonExtJwe.split(".");
    await expect(
      compactDecrypt([np, "AQID", niv, nct, ntag].join("."), nonExtGcm),
    ).rejects.toThrow("Encountered unexpected JWE Encrypted Key");
    await expect(
      compactDecrypt([np, "", "", nct, ntag].join("."), nonExtGcm),
    ).rejects.toThrow("JWE Initialization Vector missing");
    await expect(
      compactDecrypt([np, "", niv, nct, ""].join("."), nonExtGcm),
    ).rejects.toThrow("JWE Authentication Tag missing");
    await expect(
      compactDecrypt([np, "", "AQID", nct, ntag].join("."), nonExtGcm),
    ).rejects.toThrow("Invalid Initialization Vector length");
    await expect(
      compactDecrypt([np, "", niv, nct, "AQID"].join("."), nonExtGcm),
    ).rejects.toThrow("Invalid Authentication Tag length");
    const flippedTag = Buffer.from(ntag, "base64url");
    flippedTag[0] ^= 0xff;
    await expect(
      compactDecrypt(
        [np, "", niv, nct, flippedTag.toString("base64url")].join("."),
        nonExtGcm,
      ),
    ).rejects.toThrow(errors.JWEDecryptionFailed);

    // AES-CBC-HS256 tampering: short tag, bad tag, bad ciphertext, swapped halves
    const cbcSecret = randomBytes(32);
    const cbcJwe = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "dir", enc: "A128CBC-HS256" })
      .encryptSync(cbcSecret);
    const [cp, , civ, cct, ctag] = cbcJwe.split(".");
    expect(() =>
      compactDecryptSync([cp, "", civ, cct, "AQID"].join("."), cbcSecret),
    ).toThrow(errors.JWEDecryptionFailed);
    expect(() =>
      compactDecryptSync([cp, "", civ, "AQID", ctag].join("."), cbcSecret),
    ).toThrow(errors.JWEDecryptionFailed);
    const swapped = new Uint8Array(32);
    swapped.set(cbcSecret.subarray(16), 0);
    swapped.set(cbcSecret.subarray(0, 16), 16);
    expect(() => compactDecryptSync(cbcJwe, swapped)).toThrow(
      errors.JWEDecryptionFailed,
    );

    // RSA-OAEP Bleichenbacher mitigation: wrong unwrapped CEK length & malformed encrypted_key
    const rsaJwe = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
      .encryptSync(rsa2048.publicKey);
    const [rp, , riv, rct, rtag] = rsaJwe.split(".");
    const wrongLenEk = publicEncrypt(
      { key: rsa2048.publicKey, oaepHash: "sha256" },
      new Uint8Array(1),
    ).toString("base64url");
    const randomEk = randomBytes(256).toString("base64url");
    const nonExtRsa = await jose.generateKeyPair("RSA-OAEP-256");
    const nonExtRsaJwe = await new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
      .encrypt(nonExtRsa.publicKey);
    const [nrp, , nriv, nrct, nrtag] = nonExtRsaJwe.split(".");
    const wrongLenNonExtEk = Buffer.from(
      await crypto.subtle.encrypt(
        "RSA-OAEP",
        nonExtRsa.publicKey,
        new Uint8Array(1),
      ),
    ).toString("base64url");

    for (const ek of [wrongLenEk, randomEk]) {
      expect(() =>
        compactDecryptSync(
          [rp, ek, riv, rct, rtag].join("."),
          rsa2048.privateKey,
        ),
      ).toThrow(errors.JWEDecryptionFailed);
    }
    await expect(
      compactDecrypt(
        [nrp, wrongLenNonExtEk, nriv, nrct, nrtag].join("."),
        nonExtRsa.privateKey,
      ),
    ).rejects.toThrow(errors.JWEDecryptionFailed);
    await expect(
      compactDecrypt(
        [nrp, randomEk, nriv, nrct, nrtag].join("."),
        nonExtRsa.privateKey,
      ),
    ).rejects.toThrow(errors.JWEDecryptionFailed);
  });

  it("validates PBES2, AES-KW, AES-GCMKW, and ECDH-ES header parameters on encrypt and decrypt", async () => {
    // PBES2 encrypt validation & default p2c=2048
    const defaultPbes = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "PBES2-HS256+A128KW", enc: "A128GCM" })
      .encryptSync(secret16);
    expect(decodeProtectedHeader(defaultPbes).p2c).toBe(2048);
    expect(() => compactDecryptSync(defaultPbes, secret16)).toThrow(
      errors.JOSEAlgNotAllowed,
    );
    expect(
      compactDecryptSync(defaultPbes, secret16, {
        keyManagementAlgorithms: ["PBES2-HS256+A128KW"],
        maxPBES2Count: Infinity,
      }).plaintext,
    ).toEqual(plaintext);
    for (const badMaxP2c of [0, -1, 1.5, Number.NaN]) {
      expect(() =>
        compactDecryptSync(defaultPbes, secret16, {
          keyManagementAlgorithms: ["PBES2-HS256+A128KW"],
          maxPBES2Count: badMaxP2c,
        }),
      ).toThrow("maxPBES2Count must be a positive safe integer or Infinity");
    }
    expect(() =>
      compactDecryptSync(defaultPbes, secret16, {
        keyManagementAlgorithms: ["PBES2-HS256+A128KW"],
        maxPBES2Count: 1024,
      }),
    ).toThrow('JOSE Header "p2c" (PBES2 Count) out is of acceptable bounds');

    for (const badP2c of [0, -1, 1.5]) {
      expect(() =>
        new CompactEncrypt(plaintext)
          .setProtectedHeader({ alg: "PBES2-HS256+A128KW", enc: "A128GCM" })
          .setKeyManagementParameters({ p2c: badP2c })
          .encryptSync(secret16),
      ).toThrow("PBES2 Count Input must be a positive integer");
    }
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "PBES2-HS256+A128KW", enc: "A128GCM" })
        .setKeyManagementParameters({ p2s: new Uint8Array(4) })
        .encryptSync(secret16),
    ).toThrow("PBES2 Salt Input must be 8 or more octets");

    // PBES2 decrypt header tampering (sync + non-extractable async)
    const nonExtPbkdf2 = await crypto.subtle.importKey(
      "raw",
      secret16,
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const makeTamperedHeaderJwe = (hdr: Record<string, unknown>, ek = "AQID") =>
      [
        Buffer.from(JSON.stringify(hdr)).toString("base64url"),
        ek,
        new Uint8Array(12).toString?.() ? "AAAAAAAAAAAAAAAA" : "",
        "AA",
        "AAAAAAAAAAAAAAAAAAAAAA",
      ].join(".");

    for (const [hdr, msg] of [
      [
        { alg: "PBES2-HS256+A128KW", enc: "A128GCM", p2s: "AAAAAAAAAAA" },
        'JOSE Header "p2c" (PBES2 Count) missing or invalid',
      ],
      [
        {
          alg: "PBES2-HS256+A128KW",
          enc: "A128GCM",
          p2c: 1.5,
          p2s: "AAAAAAAAAAA",
        },
        "PBES2 Count Input must be a positive integer",
      ],
      [
        { alg: "PBES2-HS256+A128KW", enc: "A128GCM", p2c: 10 },
        'JOSE Header "p2s" (PBES2 Salt) missing or invalid',
      ],
      [
        { alg: "PBES2-HS256+A128KW", enc: "A128GCM", p2c: 10, p2s: "AQID" },
        "PBES2 Salt Input must be 8 or more octets",
      ],
      [
        {
          alg: "PBES2-HS256+A128KW",
          enc: "A128GCM",
          p2c: 20_000,
          p2s: "AAAAAAAAAAA",
        },
        'JOSE Header "p2c" (PBES2 Count) out is of acceptable bounds',
      ],
    ] as const) {
      const token = makeTamperedHeaderJwe(hdr);
      expect(() =>
        compactDecryptSync(token, secret16, {
          keyManagementAlgorithms: ["PBES2-HS256+A128KW"],
        }),
      ).toThrow(msg);
      await expect(
        compactDecrypt(token, nonExtPbkdf2, {
          keyManagementAlgorithms: ["PBES2-HS256+A128KW"],
        }),
      ).rejects.toThrow(msg);
    }

    // AES-KW wrong KEK length & missing encrypted_key
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "A128KW", enc: "A128GCM" })
        .encryptSync(secret32),
    ).toThrow(
      "Invalid Key Encryption Key length. Expected 128 bits, got 256 bits",
    );
    expect(() =>
      compactDecryptSync(
        makeTamperedHeaderJwe({ alg: "A128KW", enc: "A128GCM" }, ""),
        secret16,
      ),
    ).toThrow("JWE Encrypted Key missing");
    expect(() =>
      compactDecryptSync(
        makeTamperedHeaderJwe({ alg: "A128KW", enc: "A128GCM" }, "AQID"),
        secret32,
      ),
    ).toThrow(
      "Invalid Key Encryption Key length. Expected 128 bits, got 256 bits",
    );

    // AES-GCMKW header validation (sync + non-extractable async)
    const nonExtGcmKw = await jose.generateSecret("A128GCMKW");
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "A128GCMKW", enc: "A128GCM" })
        .setKeyManagementParameters({ iv: "bad" as unknown as Uint8Array })
        .encryptSync(secret16),
    ).toThrow('"iv" must be an instance of Uint8Array');
    await expect(
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "A128GCMKW", enc: "A128GCM" })
        .setKeyManagementParameters({ iv: "bad" as unknown as Uint8Array })
        .encrypt(nonExtGcmKw),
    ).rejects.toThrow('"iv" must be an instance of Uint8Array');
    await expect(
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "A128GCMKW", enc: "A128GCM" })
        .setKeyManagementParameters({ iv: new Uint8Array(8) })
        .encrypt(nonExtGcmKw),
    ).rejects.toThrow("Invalid Initialization Vector length");

    for (const [hdr, msg] of [
      [
        { alg: "A128GCMKW", enc: "A128GCM", tag: "AAAAAAAAAAAAAAAAAAAAAA" },
        'JOSE Header "iv" (Initialization Vector) missing or invalid',
      ],
      [
        { alg: "A128GCMKW", enc: "A128GCM", iv: "AAAAAAAAAAAAAAAA" },
        'JOSE Header "tag" (Authentication Tag) missing or invalid',
      ],
      [
        {
          alg: "A128GCMKW",
          enc: "A128GCM",
          iv: "AQID",
          tag: "AAAAAAAAAAAAAAAAAAAAAA",
        },
        "Invalid Initialization Vector length",
      ],
      [
        {
          alg: "A128GCMKW",
          enc: "A128GCM",
          iv: "AAAAAAAAAAAAAAAA",
          tag: "AQID",
        },
        "Invalid Authentication Tag length",
      ],
    ] as const) {
      const token = makeTamperedHeaderJwe(hdr);
      expect(() => compactDecryptSync(token, secret16)).toThrow(msg);
      await expect(compactDecrypt(token, nonExtGcmKw)).rejects.toThrow(msg);
    }

    // ECDH-ES apu/apv/epk validation (sync + async + missing getPublicKey fallback)
    for (const param of ["apu", "apv"] as const) {
      expect(() =>
        new CompactEncrypt(plaintext)
          .setProtectedHeader({ alg: "ECDH-ES", enc: "A128GCM" })
          .setKeyManagementParameters({ [param]: "bad" as never })
          .encryptSync(p256.publicKey),
      ).toThrow(`"${param}" must be an instance of Uint8Array`);
    }
    for (const falsyEpk of [null, false, 0, ""]) {
      expect(() =>
        new CompactEncrypt(plaintext)
          .setProtectedHeader({ alg: "ECDH-ES", enc: "A128GCM" })
          .setKeyManagementParameters({ epk: falsyEpk as never })
          .encryptSync(p256.publicKey),
      ).toThrow(TypeError);
    }

    const ownDesc = Object.getOwnPropertyDescriptor(
      crypto.subtle,
      "getPublicKey",
    );
    Object.defineProperty(crypto.subtle, "getPublicKey", {
      configurable: true,
      value: undefined,
    });
    try {
      const nonExtEpk = (
        await crypto.subtle.generateKey(
          { name: "ECDH", namedCurve: "P-256" },
          false,
          ["deriveBits"],
        )
      ).privateKey;
      await expect(
        new CompactEncrypt(plaintext)
          .setProtectedHeader({ alg: "ECDH-ES", enc: "A128GCM" })
          .setKeyManagementParameters({ epk: nonExtEpk })
          .encrypt(p256.publicKey),
      ).rejects.toThrow('CryptoKey for "epk" must be extractable');
    } finally {
      if (ownDesc) {
        Object.defineProperty(crypto.subtle, "getPublicKey", ownDesc);
      } else {
        Reflect.deleteProperty(crypto.subtle, "getPublicKey");
      }
    }

    // ECDH-ES apu/apv supplied via setProtectedHeader() without setKeyManagementParameters()
    // (regression test for header/KDF consistency across direct, key-wrapping, sync, and async)
    const nonExtP256Pub = await crypto.subtle.importKey(
      "jwk",
      p256.publicKey.export({ format: "jwk" }),
      { name: "ECDH", namedCurve: "P-256" },
      false,
      [],
    );
    for (const ecdhAlg of ["ECDH-ES", "ECDH-ES+A128KW"] as const) {
      const syncToken = new CompactEncrypt(plaintext)
        .setProtectedHeader({
          alg: ecdhAlg,
          enc: "A128GCM",
          apu: "QWxpY2U",
          apv: "Qm9i",
        })
        .encryptSync(p256.publicKey);
      expect(decodeProtectedHeader(syncToken)).toMatchObject({
        apu: "QWxpY2U",
        apv: "Qm9i",
      });
      expect(compactDecryptSync(syncToken, p256.privateKey).plaintext).toEqual(
        plaintext,
      );
      expect(
        (await jose.compactDecrypt(syncToken, p256.privateKey)).plaintext,
      ).toEqual(plaintext);

      const asyncToken = await new CompactEncrypt(plaintext)
        .setProtectedHeader({
          alg: ecdhAlg,
          enc: "A128GCM",
          apu: "QWxpY2U",
          apv: "Qm9i",
        })
        .encrypt(nonExtP256Pub);
      expect(
        (await compactDecrypt(asyncToken, p256.privateKey)).plaintext,
      ).toEqual(plaintext);
      expect(
        (await jose.compactDecrypt(asyncToken, p256.privateKey)).plaintext,
      ).toEqual(plaintext);

      // setKeyManagementParameters({ apu: new Uint8Array(0) }) overrides protectedHeader.apu consistently
      const overriddenToken = new CompactEncrypt(plaintext)
        .setProtectedHeader({
          alg: ecdhAlg,
          enc: "A128GCM",
          apu: "QWxpY2U",
        })
        .setKeyManagementParameters({ apu: new Uint8Array(0) })
        .encryptSync(p256.publicKey);
      expect(decodeProtectedHeader(overriddenToken).apu).toBe("");
      expect(
        compactDecryptSync(overriddenToken, p256.privateKey).plaintext,
      ).toEqual(plaintext);
      expect(
        (await jose.compactDecrypt(overriddenToken, p256.privateKey)).plaintext,
      ).toEqual(plaintext);
    }

    // Identical apu and apv rejected on encrypt and decrypt, and malformed header apu/apv rejected on encrypt
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({
          alg: "ECDH-ES",
          enc: "A128GCM",
          apu: "QWxpY2U",
          apv: "QWxpY2U",
        })
        .encryptSync(p256.publicKey),
    ).toThrow('JOSE Header "apu" and "apv" values must be distinct');
    await expect(
      new jose.CompactEncrypt(plaintext)
        .setProtectedHeader({
          alg: "ECDH-ES",
          enc: "A128GCM",
          apu: "QWxpY2U",
          apv: "QWxpY2U",
        })
        .encrypt(p256.publicKey),
    ).rejects.toThrow('JOSE Header "apu" and "apv" values must be distinct');

    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({
          alg: "ECDH-ES",
          enc: "A128GCM",
          apu: 123,
        })
        .encryptSync(p256.publicKey),
    ).toThrow('JOSE Header "apu" (Agreement PartyUInfo) invalid');

    // ECDH-ES decrypt epk/apu/apv validation & malformed EC point uniform decryption failure
    for (const [hdr, expectedErr] of [
      [{ alg: "ECDH-ES", enc: "A128GCM" }, errors.JWEInvalid],
      [
        {
          alg: "ECDH-ES",
          enc: "A128GCM",
          epk: { ...p256.publicKey.export({ format: "jwk" }), d: "AA" },
        },
        errors.JWEInvalid,
      ],
      [
        {
          alg: "ECDH-ES",
          enc: "A128GCM",
          epk: p256.publicKey.export({ format: "jwk" }),
          apu: "QWxpY2U",
          apv: "QWxpY2U",
        },
        errors.JWEInvalid,
      ],
      [
        { alg: "ECDH-ES", enc: "A128GCM", epk: { kty: "RSA" } },
        errors.JOSENotSupported,
      ],
      [
        {
          alg: "ECDH-ES",
          enc: "A128GCM",
          epk: { kty: "OKP", crv: "Ed25519", x: "AA" },
        },
        errors.JOSENotSupported,
      ],
      [
        {
          alg: "ECDH-ES",
          enc: "A128GCM",
          epk: { kty: "EC", crv: "secp256k1", x: "AA", y: "AA" },
        },
        errors.JOSENotSupported,
      ],
      [
        {
          alg: "ECDH-ES",
          enc: "A128GCM",
          epk: p256.publicKey.export({ format: "jwk" }),
          apu: 123,
        },
        errors.JWEInvalid,
      ],
      [
        {
          alg: "ECDH-ES",
          enc: "A128GCM",
          epk: p256.publicKey.export({ format: "jwk" }),
          apv: 123,
        },
        errors.JWEInvalid,
      ],
      [
        {
          alg: "ECDH-ES",
          enc: "A128GCM",
          epk: { kty: "EC", crv: "P-256", x: "AA", y: "AA" },
        },
        errors.JWEDecryptionFailed,
      ],
    ] as const) {
      const token = makeTamperedHeaderJwe(hdr, "");
      expect(() => compactDecryptSync(token, p256.privateKey)).toThrow(
        expectedErr,
      );
    }
  });

  it("validates KeyObject, CryptoKey, and JWK inputs 1:1 with jose", async () => {
    // Invalid primitive / object / function inputs
    for (const bad of [undefined, null, 123, "str", Boolean, new Date(0), []]) {
      expect(() =>
        new CompactEncrypt(plaintext)
          .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
          .encryptSync(bad as never),
      ).toThrow(TypeError);
      expect(() =>
        new CompactEncrypt(plaintext)
          .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
          .encryptSync(bad as never),
      ).toThrow(TypeError);
    }

    // KeyObject validation: symmetric vs asymmetric, public vs private, RSA < 2048, wrong type, unsupported curve
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .encryptSync(rsa2048.publicKey),
    ).toThrow(
      'KeyObject instances for symmetric algorithms must be of type "secret"',
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
        .encryptSync(rsa2048.privateKey),
    ).toThrow(
      'KeyObject instances for asymmetric algorithm encryption must be of type "public"',
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
        .encryptSync(rsa1024.publicKey),
    ).toThrow(
      "RSA-OAEP-256 requires key modulusLength to be 2048 bits or larger",
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
        .encryptSync(p256.publicKey),
    ).toThrow(
      "KeyObject does not support this operation, its asymmetricKeyType must be rsa",
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES", enc: "A128GCM" })
        .encryptSync(rsa2048.publicKey),
    ).toThrow(
      "KeyObject does not support this operation, its asymmetricKeyType must be ec or x25519",
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES", enc: "A128GCM" })
        .encryptSync(secp256k1.publicKey),
    ).toThrow(errors.JOSENotSupported);

    // CryptoKey validation: CBC rejection, wrong alg/hash/length/modulus/usage, non-extractable in sync
    const cbcCryptoKey = await crypto.subtle.importKey(
      "raw",
      secret32,
      "AES-CBC",
      true,
      ["encrypt"],
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128CBC-HS256" })
        .encryptSync(cbcCryptoKey),
    ).toThrow(
      "Key must be of type Uint8Array. Received an instance of CryptoKey",
    );

    const hmacKey = await crypto.subtle.importKey(
      "raw",
      secret16,
      { name: "HMAC", hash: "SHA-256" },
      true,
      ["sign"],
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .encryptSync(hmacKey),
    ).toThrow(
      "CryptoKey does not support this operation, its algorithm.name must be AES-GCM",
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES", enc: "A128GCM" })
        .encryptSync(
          ed25519.publicKey.toCryptoKey({ name: "Ed25519" }, true, [
            "verify",
          ]) as unknown as CryptoKey,
        ),
    ).toThrow(
      "CryptoKey does not support this operation, its algorithm.name must be ECDH or X25519",
    );

    const gcm256DecryptOnly = await crypto.subtle.importKey(
      "raw",
      secret32,
      "AES-GCM",
      true,
      ["decrypt"],
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .encryptSync(gcm256DecryptOnly),
    ).toThrow(
      "CryptoKey does not support this operation, its algorithm.length must be 128",
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
        .encryptSync(gcm256DecryptOnly),
    ).toThrow(
      "CryptoKey does not support this operation, its usages must include encrypt.",
    );

    const kwUnwrapOnly = await crypto.subtle.importKey(
      "raw",
      secret16,
      "AES-KW",
      true,
      ["unwrapKey"],
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "A128KW", enc: "A128GCM" })
        .encryptSync(kwUnwrapOnly),
    ).toThrow(
      "CryptoKey does not support this operation, its usages must include wrapKey.",
    );

    const pbkdf2DeriveKeyOnly = await crypto.subtle.importKey(
      "raw",
      secret16,
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    await expect(
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "PBES2-HS256+A128KW", enc: "A128GCM" })
        .encrypt(pbkdf2DeriveKeyOnly),
    ).rejects.toThrow(
      "CryptoKey does not support this operation, its usages must include deriveBits.",
    );

    const rsaSha1Key = (
      await crypto.subtle.generateKey(
        {
          name: "RSA-OAEP",
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: "SHA-1",
        },
        true,
        ["wrapKey", "unwrapKey"],
      )
    ).publicKey;
    const rsa1024CryptoKey = (
      await crypto.subtle.generateKey(
        {
          name: "RSA-OAEP",
          modulusLength: 1024,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: "SHA-256",
        },
        true,
        ["encrypt", "decrypt"],
      )
    ).publicKey;
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
        .encryptSync(rsa1024CryptoKey),
    ).toThrow(
      "RSA-OAEP-256 requires key modulusLength to be 2048 bits or larger",
    );
    const ecdhBadUsagePriv = await crypto.subtle.importKey(
      "pkcs8",
      p256.privateKey.export({ format: "der", type: "pkcs8" }),
      { name: "ECDH", namedCurve: "P-256" },
      true,
      ["deriveKey"],
    );
    const sampleEcdhJwe = new CompactEncrypt(plaintext)
      .setProtectedHeader({ alg: "ECDH-ES", enc: "A128GCM" })
      .encryptSync(p256.publicKey);
    expect(() => compactDecryptSync(sampleEcdhJwe, ecdhBadUsagePriv)).toThrow(
      "CryptoKey does not support this operation, its usages must include deriveBits.",
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
        .encryptSync(rsaSha1Key),
    ).toThrow(
      "CryptoKey does not support this operation, its algorithm.hash must be SHA-256",
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "RSA-OAEP", enc: "A128GCM" })
        .encryptSync(rsaSha1Key),
    ).toThrow(
      "CryptoKey does not support this operation, its usages must include encrypt.",
    );

    const nonExtSecret = await jose.generateSecret("A128GCM");
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .encryptSync(nonExtSecret),
    ).toThrow(
      "Non-extractable CryptoKey is not supported in synchronous JWE operations",
    );

    // JWK metadata & parameter validation
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .encryptSync({ kty: "oct", k: "AA", ext: "yes" as unknown as boolean }),
    ).toThrow('"ext" (Extractable) Parameter must be a boolean');
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .encryptSync({ kty: "oct", k: "AA", key_ops: ["encrypt", "encrypt"] }),
    ).toThrow(
      '"key_ops" (Key Operations) Parameter must be an array of unique strings',
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .encryptSync({}),
    ).toThrow(TypeError);
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .encryptSync({ kty: "RSA" }),
    ).toThrow(
      'JSON Web Key for symmetric algorithms must have JWK "kty" (Key Type) equal to "oct" and the JWK "k" (Key Value) present',
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
        .encryptSync({ kty: "RSA", d: "AA" }),
    ).toThrow("JSON Web Key for this operation must be a public JWK");
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .encryptSync({ kty: "oct", k: "AA", use: "sig" }),
    ).toThrow(
      'Invalid key for this operation, its "use" must be "enc" when present',
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "dir", enc: "A128GCM" })
        .encryptSync({ kty: "oct", k: "AA", alg: "A256GCM" }),
    ).toThrow(
      'Invalid key for this operation, its "alg" must be "A128GCM" when present',
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "A128KW", enc: "A128GCM" })
        .encryptSync({ kty: "oct", k: "AA", key_ops: ["encrypt"] }),
    ).toThrow(
      'Invalid key for this operation, its "key_ops" must include "wrapKey" when present',
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "RSA-OAEP-256", enc: "A128GCM" })
        .encryptSync({
          ...(rsa2048.publicKey.export({ format: "jwk" }) as Record<
            string,
            unknown
          >),
          oth: [{}],
        }),
    ).toThrow(
      'RSA JWK "oth" (Other Primes Info) Parameter value is not supported',
    );
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES", enc: "A128GCM" })
        .encryptSync({ kty: "OKP", crv: "Ed25519", x: "AA" }),
    ).toThrow('Invalid or unsupported JWK "alg" (Algorithm) Parameter value');
    expect(() =>
      new CompactEncrypt(plaintext)
        .setProtectedHeader({ alg: "ECDH-ES", enc: "A128GCM" })
        .encryptSync({ kty: "EC", crv: "secp256k1", x: "AA", y: "AA" }),
    ).toThrow(
      "ECDH with the provided key is not allowed or not supported by your javascript runtime",
    );
  });
});
