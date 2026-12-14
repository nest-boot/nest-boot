import { ConfigService } from "@nest-boot/config";
import { Test } from "@nestjs/testing";

import { createConfigStub } from "../../config/test/fixtures/create-config-stub.mjs";
import { HashModule, HashService } from "./index.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";
const TEST_SECRET_ALT = "anotherSecretThatIsAtLeast32Char!";

describe("HashModule", () => {
  beforeEach(() => {
    vi.stubEnv("HASH_SECRET", undefined);
    vi.stubEnv("APP_SECRET", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("validates secret presence, minimum length, and entropy across module registrations", async () => {
    await expect(
      Test.createTestingModule({ imports: [HashModule] }).compile(),
    ).rejects.toThrow("Hash secret is required.");

    await expect(
      Test.createTestingModule({
        imports: [HashModule.forRoot({ secret: "short" })],
      }).compile(),
    ).rejects.toThrow("Hash secret must be at least 32 characters long.");

    await expect(
      Test.createTestingModule({
        imports: [HashModule.forRoot({ secret: "a".repeat(32) })],
      }).compile(),
    ).rejects.toThrow("Hash secret appears low-entropy.");
  });

  it("resolves HashService via ConfigModule (HASH_SECRET, APP_SECRET) and forRootAsync", async () => {
    vi.stubEnv("HASH_SECRET", TEST_SECRET);
    const directRef = await Test.createTestingModule({
      imports: [HashModule],
    }).compile();
    try {
      const hashService = directRef.get(HashService);
      const hashed = await hashService.hash("password");
      expect(await hashService.verify(hashed, "password")).toBe(true);
    } finally {
      await directRef.close();
    }

    vi.stubEnv("HASH_SECRET", undefined);
    vi.stubEnv("APP_SECRET", TEST_SECRET);
    const fallbackRef = await Test.createTestingModule({
      imports: [HashModule.forRoot({})],
    }).compile();
    try {
      const hashService = fallbackRef.get(HashService);
      const hashed = await hashService.hash("password");
      expect(await hashService.verify(hashed, "password")).toBe(true);
    } finally {
      await fallbackRef.close();
    }

    vi.stubEnv("APP_SECRET", undefined);
    const configOverrideRef = await Test.createTestingModule({
      imports: [HashModule],
    })
      .overrideProvider(ConfigService)
      .useValue(createConfigStub({ HASH_SECRET: TEST_SECRET_ALT }))
      .compile();
    try {
      const hashService = configOverrideRef.get(HashService);
      const hashed = await hashService.hash("password", {
        context: "user:pin",
      });
      expect(
        await hashService.verify(hashed, "password", { context: "user:pin" }),
      ).toBe(true);
    } finally {
      await configOverrideRef.close();
    }

    const asyncRef = await Test.createTestingModule({
      imports: [
        HashModule.forRootAsync({
          useFactory: () => ({ secret: TEST_SECRET }),
        }),
      ],
    }).compile();
    try {
      const hashService = asyncRef.get(HashService);
      const hashed = await hashService.hash("password");
      expect(await hashService.verify(hashed, "password")).toBe(true);
    } finally {
      await asyncRef.close();
    }
  });
});
