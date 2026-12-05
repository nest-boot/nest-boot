import { HashService } from "../index.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";
const TEST_SECRET_ALT = "anotherSecretThatIsAtLeast32Char";

describe("HashService", () => {
  beforeEach(() => {
    (HashService as unknown as { _instance: undefined })._instance = undefined;
  });

  it("requires init before accessing the static singleton and delegates static async/sync operations", async () => {
    expect(() => HashService.instance).toThrow("HashService not initialized");

    HashService.init();
    const unkeyedHash = HashService.hashSync("password");
    expect(HashService.verifySync(unkeyedHash, "password")).toBe(true);
    expect(HashService.verifySync(unkeyedHash, "wrongpassword")).toBe(false);

    HashService.init(TEST_SECRET);
    expect(HashService.instance).toBeInstanceOf(HashService);

    const asyncHash = await HashService.hash("password");
    expect(asyncHash).toContain("$argon2");
    expect(await HashService.verify(asyncHash, "password")).toBe(true);
    expect(
      await HashService.verify(asyncHash, "password", TEST_SECRET_ALT),
    ).toBe(false);

    const altAsyncHash = await HashService.hash("password", TEST_SECRET_ALT);
    expect(
      await HashService.verify(altAsyncHash, "password", TEST_SECRET_ALT),
    ).toBe(true);

    const altSyncHash = HashService.hashSync("password", TEST_SECRET_ALT);
    expect(
      HashService.verifySync(altSyncHash, "password", TEST_SECRET_ALT),
    ).toBe(true);
    expect(HashService.verifySync(altSyncHash, "password")).toBe(false);
  });

  it("hashes and verifies instance values with default, overridden, and unkeyed secrets", async () => {
    const unkeyed = new HashService();
    const unkeyedHash = await unkeyed.hash("password");
    expect(await unkeyed.verify(unkeyedHash, "password")).toBe(true);

    const service = new HashService(TEST_SECRET);
    const defaultHash = await service.hash("password");
    expect(await service.verify(defaultHash, "password")).toBe(true);
    expect(await service.verify(defaultHash, "wrongpassword")).toBe(false);
    expect(await service.verify(defaultHash, "password", TEST_SECRET_ALT)).toBe(
      false,
    );

    // eslint-disable-next-line @typescript-eslint/no-deprecated
    const deprecatedHash = await service.create("password", TEST_SECRET_ALT);
    expect(
      await service.verify(deprecatedHash, "password", TEST_SECRET_ALT),
    ).toBe(true);
    expect(await service.verify(deprecatedHash, "password")).toBe(false);
  });
});
