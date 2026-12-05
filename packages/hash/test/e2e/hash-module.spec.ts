import { Test } from "@nestjs/testing";

import { HashModule, HashService } from "../../src/index.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";

describe("HashModule", () => {
  beforeEach(() => {
    (HashService as unknown as { _instance: undefined })._instance = undefined;
    vi.stubEnv("HASH_SECRET", undefined);
    vi.stubEnv("APP_SECRET", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("static import", () => {
    it("should throw error when secret is missing", async () => {
      await expect(
        Test.createTestingModule({
          imports: [HashModule],
        }).compile(),
      ).rejects.toThrow("Hash secret is required.");
    });

    it("should use HASH_SECRET env when no secret option provided", async () => {
      vi.stubEnv("HASH_SECRET", TEST_SECRET);

      const moduleRef = await Test.createTestingModule({
        imports: [HashModule],
      }).compile();

      expect(moduleRef.get(HashService)).toBe(HashService.instance);
    });
  });

  describe("forRoot", () => {
    it("should use APP_SECRET env when no secret or HASH_SECRET provided", async () => {
      vi.stubEnv("APP_SECRET", TEST_SECRET);

      const moduleRef = await Test.createTestingModule({
        imports: [HashModule.forRoot({})],
      }).compile();

      expect(moduleRef.get(HashService)).toBe(HashService.instance);
    });

    it("should throw error when secret is too short", async () => {
      await expect(
        Test.createTestingModule({
          imports: [HashModule.forRoot({ secret: "short" })],
        }).compile(),
      ).rejects.toThrow("Hash secret must be at least 32 characters long.");
    });

    it("should throw error when secret has low entropy", async () => {
      await expect(
        Test.createTestingModule({
          imports: [HashModule.forRoot({ secret: "a".repeat(32) })],
        }).compile(),
      ).rejects.toThrow("Hash secret appears low-entropy.");
    });
  });

  describe("forRootAsync", () => {
    it("should register module with async factory", async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [
          HashModule.forRootAsync({
            useFactory: () => ({
              secret: TEST_SECRET,
            }),
          }),
        ],
      }).compile();

      const hashService = moduleRef.get(HashService);
      const hashed = await hashService.hash("password");

      expect(await hashService.verify(hashed, "password")).toBe(true);
    });
  });
});
