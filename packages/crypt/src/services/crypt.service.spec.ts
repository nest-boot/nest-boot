import { CryptService } from "../index.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";

describe("CryptService", () => {
  beforeEach(() => {
    (CryptService as unknown as { _instance: undefined })._instance = undefined;
  });

  it("requires init before accessing the static singleton and delegates static encrypt/decrypt", async () => {
    expect(() => CryptService.instance).toThrow("CryptService not initialized");

    CryptService.init(TEST_SECRET);
    expect(CryptService.instance).toBeInstanceOf(CryptService);

    const rootCipher = await CryptService.encrypt("Hello, World!");
    expect(rootCipher).not.toBe("Hello, World!");
    expect(rootCipher.split(".")).toHaveLength(5);
    expect(await CryptService.decrypt(rootCipher)).toBe("Hello, World!");

    const scopedCipher = await CryptService.encrypt("secret-key", {
      context: "jwt",
    });
    expect(await CryptService.decrypt(scopedCipher, { context: "jwt" })).toBe(
      "secret-key",
    );
    await expect(CryptService.decrypt(scopedCipher)).rejects.toThrow();
    await expect(
      CryptService.decrypt(scopedCipher, { context: "other" }),
    ).rejects.toThrow();
  });

  it("isolates root and contextual keys and reuses cached derived keys", async () => {
    const service = new CryptService(TEST_SECRET);
    const rootCipher = await service.encrypt("payload");
    const jwtCipher1 = await service.encrypt("payload", { context: "jwt" });
    const jwtCipher2 = await service.encrypt("payload-2", { context: "jwt" });

    expect(await service.decrypt(rootCipher)).toBe("payload");
    expect(await service.decrypt(jwtCipher1, { context: "jwt" })).toBe(
      "payload",
    );
    expect(await service.decrypt(jwtCipher2, { context: "jwt" })).toBe(
      "payload-2",
    );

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
    "rejects invalid context %j",
    async (context) => {
      const service = new CryptService(TEST_SECRET);
      await expect(service.encrypt("data", { context })).rejects.toThrow(
        "Crypt context must be a non-empty string.",
      );
      await expect(service.decrypt("data", { context })).rejects.toThrow(
        "Crypt context must be a non-empty string.",
      );
    },
  );
});
