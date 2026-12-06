import { CryptService } from "../index.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";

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

    const rootCipher = await CryptService.encrypt("\uFEFFHello, World!");
    expect(rootCipher).not.toBe("\uFEFFHello, World!");
    expect(rootCipher.split(".")).toHaveLength(5);
    expect(await CryptService.decrypt(rootCipher)).toBe("\uFEFFHello, World!");
    expect(CryptService.decryptSync(rootCipher)).toBe("\uFEFFHello, World!");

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

  it("isolates root and contextual keys with stateless on-demand derivation", async () => {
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
