import { hkdfSync } from "node:crypto";

import { CompactEncrypt } from "node-jwe";

import { CryptService } from "../index.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";
const encoder = new TextEncoder();

describe("CryptService", () => {
  beforeEach(() => {
    (CryptService as unknown as { _instance: undefined })._instance = undefined;
  });

  it("requires init before accessing the static singleton and delegates static sync/async encrypt and decrypt", async () => {
    expect(() => CryptService.instance).toThrow("CryptService not initialized");
    expect(() => CryptService.encryptSync("x")).toThrow(
      "CryptService not initialized",
    );
    expect(() => CryptService.decryptSync("x")).toThrow(
      "CryptService not initialized",
    );

    CryptService.init(TEST_SECRET);
    expect(CryptService.instance).toBeInstanceOf(CryptService);

    const rootCipher = await CryptService.encrypt("Hello, World!");
    expect(rootCipher).not.toBe("Hello, World!");
    expect(rootCipher.split(".")).toHaveLength(5);
    expect(await CryptService.decrypt(rootCipher)).toBe("Hello, World!");
    expect(CryptService.decryptSync(rootCipher)).toBe("Hello, World!");

    const syncScoped = CryptService.encryptSync("secret-key", {
      context: "jwt",
    });
    expect(await CryptService.decrypt(syncScoped, { context: "jwt" })).toBe(
      "secret-key",
    );
    expect(CryptService.decryptSync(syncScoped, { context: "jwt" })).toBe(
      "secret-key",
    );
    expect(() => CryptService.decryptSync(syncScoped)).toThrow();
    await expect(CryptService.decrypt(syncScoped)).rejects.toThrow();
    await expect(
      CryptService.decrypt(syncScoped, { context: "other" }),
    ).rejects.toThrow();
  });

  it("isolates root and contextual keys and reuses cached derived keys", async () => {
    const service = new CryptService(TEST_SECRET);
    const rootCipher = service.encryptSync("payload");
    const jwtCipher1 = await service.encrypt("payload", { context: "jwt" });
    const jwtCipher2 = service.encryptSync("payload-2", { context: "jwt" });

    expect(await service.decrypt(rootCipher)).toBe("payload");
    expect(service.decryptSync(jwtCipher1, { context: "jwt" })).toBe("payload");
    expect(await service.decrypt(jwtCipher2, { context: "jwt" })).toBe(
      "payload-2",
    );

    expect(() => service.decryptSync("invalid-jwe")).toThrow();
    await expect(service.decrypt("invalid-jwe")).rejects.toThrow();
    await expect(service.decrypt(jwtCipher1)).rejects.toThrow();
    await expect(
      service.decrypt(jwtCipher1, { context: "other" }),
    ).rejects.toThrow();
    await expect(
      service.decrypt(rootCipher, { context: "jwt" }),
    ).rejects.toThrow();

    // Legacy v8.0 ciphertexts (unprefixed HKDF info) remain decryptable within their matching scope
    const legacyRootKey = new Uint8Array(
      hkdfSync(
        "sha256",
        encoder.encode(TEST_SECRET),
        new Uint8Array(0),
        new Uint8Array(0),
        32,
      ),
    );
    const legacyJwtKey = new Uint8Array(
      hkdfSync(
        "sha256",
        encoder.encode(TEST_SECRET),
        new Uint8Array(0),
        encoder.encode("jwt"),
        32,
      ),
    );
    const legacyRootJwe = new CompactEncrypt(encoder.encode("legacy-root"))
      .setProtectedHeader({ alg: "A256GCMKW", enc: "A256GCM" })
      .encryptSync(legacyRootKey);
    const legacyJwtJwe = new CompactEncrypt(encoder.encode("legacy-jwt"))
      .setProtectedHeader({ alg: "A256GCMKW", enc: "A256GCM" })
      .encryptSync(legacyJwtKey);

    expect(service.decryptSync(legacyRootJwe)).toBe("legacy-root");
    expect(await service.decrypt(legacyJwtJwe, { context: "jwt" })).toBe(
      "legacy-jwt",
    );
    expect(() =>
      service.decryptSync(legacyJwtJwe, { context: "other" }),
    ).toThrow();
    expect(() => service.decryptSync(legacyJwtJwe)).toThrow();
  });

  it.each(["", "   ", null as unknown as string])(
    "rejects invalid context %j in both sync and async APIs",
    async (context) => {
      const service = new CryptService(TEST_SECRET);
      expect(() => service.encryptSync("data", { context })).toThrow(
        "Crypt context must be a non-empty string.",
      );
      expect(() => service.decryptSync("data", { context })).toThrow(
        "Crypt context must be a non-empty string.",
      );
      await expect(service.encrypt("data", { context })).rejects.toThrow(
        "Crypt context must be a non-empty string.",
      );
      await expect(service.decrypt("data", { context })).rejects.toThrow(
        "Crypt context must be a non-empty string.",
      );
    },
  );
});
