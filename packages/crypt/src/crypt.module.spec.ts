import { ConfigService } from "@nest-boot/config";
import { Test } from "@nestjs/testing";

import { createConfigStub } from "../../config/test/fixtures/create-config-stub.mjs";
import { CryptModule, CryptService } from "./index.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";
const TEST_SECRET_ALT = "anotherSecretThatIsAtLeast32Char!";

describe("CryptModule", () => {
  beforeEach(() => {
    (CryptService as unknown as { _instance: undefined })._instance = undefined;
    vi.stubEnv("CRYPT_SECRET", undefined);
    vi.stubEnv("APP_SECRET", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("validates secret presence, minimum length, and entropy across module registrations", async () => {
    await expect(
      Test.createTestingModule({ imports: [CryptModule] }).compile(),
    ).rejects.toThrow("Crypt secret is required.");

    await expect(
      Test.createTestingModule({
        imports: [CryptModule.forRoot({ secret: "short" })],
      }).compile(),
    ).rejects.toThrow("Crypt secret must be at least 32 characters long.");

    await expect(
      Test.createTestingModule({
        imports: [CryptModule.forRoot({ secret: "a".repeat(32) })],
      }).compile(),
    ).rejects.toThrow("Crypt secret appears low-entropy.");
  });

  it("resolves CryptService from CRYPT_SECRET, APP_SECRET fallback, and forRootAsync", async () => {
    vi.stubEnv("CRYPT_SECRET", TEST_SECRET);
    const directRef = await Test.createTestingModule({
      imports: [CryptModule],
    }).compile();
    try {
      expect(directRef.get(CryptService)).toBe(CryptService.instance);
    } finally {
      await directRef.close();
    }

    vi.stubEnv("CRYPT_SECRET", undefined);
    vi.stubEnv("APP_SECRET", TEST_SECRET);
    const fallbackRef = await Test.createTestingModule({
      imports: [CryptModule.forRoot({})],
    }).compile();
    try {
      expect(fallbackRef.get(CryptService)).toBe(CryptService.instance);
    } finally {
      await fallbackRef.close();
    }

    vi.stubEnv("APP_SECRET", undefined);
    const configService = createConfigStub({ CRYPT_SECRET: TEST_SECRET_ALT });
    const configOverrideRef = await Test.createTestingModule({
      imports: [CryptModule],
    })
      .overrideProvider(ConfigService)
      .useValue(configService)
      .compile();
    try {
      const cryptService = configOverrideRef.get(CryptService);
      const encrypted = await cryptService.encrypt("password", {
        context: "user:ssn",
      });
      expect(
        await cryptService.decrypt(encrypted, { context: "user:ssn" }),
      ).toBe("password");
    } finally {
      await configOverrideRef.close();
    }

    const asyncRef = await Test.createTestingModule({
      imports: [
        CryptModule.forRootAsync({
          useFactory: () => ({ secret: TEST_SECRET }),
        }),
      ],
    }).compile();
    try {
      const cryptService = asyncRef.get(CryptService);
      expect(cryptService).toBe(CryptService.instance);
      const encrypted = await cryptService.encrypt("password");
      expect(await cryptService.decrypt(encrypted)).toBe("password");
    } finally {
      await asyncRef.close();
    }
  });
});
