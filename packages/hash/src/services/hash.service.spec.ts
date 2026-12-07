import { argon2Sync } from "node:crypto";

import { HashService } from "../index.js";
import { deriveKey } from "../utils/derive-key.util.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";
const TEST_SECRET_ALT = "anotherSecretThatIsAtLeast32Char!";

describe("HashService", () => {
  beforeEach(() => {
    vi.stubEnv("HASH_SECRET", undefined);
    vi.stubEnv("APP_SECRET", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("validates secret presence, minimum length, entropy, and env fallbacks on direct construction", async () => {
    expect(() => new HashService()).toThrow("Hash secret is required.");
    expect(() => new HashService({ secret: "short" })).toThrow(
      "Hash secret must be at least 32 characters long.",
    );
    expect(() => new HashService({ secret: "a".repeat(32) })).toThrow(
      "Hash secret appears low-entropy.",
    );

    vi.stubEnv("APP_SECRET", TEST_SECRET);
    const fromAppSecret = new HashService();
    const hashed = await fromAppSecret.hash("password");
    expect(await fromAppSecret.verify(hashed, "password")).toBe(true);

    vi.stubEnv("HASH_SECRET", TEST_SECRET_ALT);
    const fromHashSecret = new HashService();
    expect(await fromHashSecret.verify(hashed, "password")).toBe(false);
  });

  it("hashes and verifies strings and Uint8Arrays with stateless HKDF pepper isolation across contexts and Argon2 variants", async () => {
    const service = new HashService({ secret: TEST_SECRET });
    const otherSecretService = new HashService({ secret: TEST_SECRET_ALT });

    const rootHash1 = await service.hash("p@ssw0rd-🚀");
    const rootHash2 = await service.hash("p@ssw0rd-🚀");
    expect(rootHash1).toMatch(
      /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/,
    );
    // Random 128-bit salt ensures identical inputs produce distinct PHC strings
    expect(rootHash1).not.toBe(rootHash2);
    expect(await service.verify(rootHash1, "p@ssw0rd-🚀")).toBe(true);
    expect(await service.verify(rootHash2, "p@ssw0rd-🚀")).toBe(true);
    expect(await service.verify(rootHash1, "wrong-password")).toBe(false);

    const binaryInput = new Uint8Array([0, 128, 255, 42]);
    const binaryHash = await service.hash(binaryInput, { context: "user:pin" });
    expect(
      await service.verify(binaryHash, binaryInput, { context: "user:pin" }),
    ).toBe(true);
    expect(await service.verify(binaryHash, binaryInput)).toBe(false);
    expect(
      await service.verify(binaryHash, binaryInput, { context: "other" }),
    ).toBe(false);
    expect(
      await otherSecretService.verify(binaryHash, binaryInput, {
        context: "user:pin",
      }),
    ).toBe(false);

    // Also verifies standard argon2i / argon2d v19 PHC hashes under the derived HKDF pepper
    const salt = Buffer.alloc(16, 9);
    const pepper = deriveKey(TEST_SECRET);
    const argon2iTag = argon2Sync("argon2i", {
      message: "legacy-variant",
      nonce: salt,
      parallelism: 1,
      tagLength: 32,
      memory: 4096,
      passes: 3,
      secret: pepper,
    });
    const argon2iPhc = `$argon2i$v=19$m=4096,t=3,p=1$${salt.toString("base64").replace(/=+$/, "")}$${argon2iTag.toString("base64").replace(/=+$/, "")}`;
    expect(await service.verify(argon2iPhc, "legacy-variant")).toBe(true);

    // Unkeyed or raw unprefixed-secret Argon2 hashes fail verification
    const rawSecretTag = argon2Sync("argon2id", {
      message: "password",
      nonce: salt,
      parallelism: 1,
      tagLength: 32,
      memory: 19456,
      passes: 2,
      secret: Buffer.from(TEST_SECRET),
    });
    const rawSecretPhc = `$argon2id$v=19$m=19456,t=2,p=1$${salt.toString("base64").replace(/=+$/, "")}$${rawSecretTag.toString("base64").replace(/=+$/, "")}`;
    expect(await service.verify(rawSecretPhc, "password")).toBe(false);
  });

  it("returns false safely without throwing on malformed, non-canonical, or out-of-bounds PHC strings", async () => {
    const service = new HashService({ secret: TEST_SECRET });
    const validSalt = Buffer.alloc(16, 1).toString("base64").replace(/=+$/, "");
    const validTag = Buffer.alloc(32, 2).toString("base64").replace(/=+$/, "");
    const shortSalt = Buffer.alloc(7, 1).toString("base64").replace(/=+$/, "");
    const longSalt = Buffer.alloc(65, 1).toString("base64").replace(/=+$/, "");
    const shortTag = Buffer.alloc(15, 2).toString("base64").replace(/=+$/, "");
    const longTag = Buffer.alloc(65, 2).toString("base64").replace(/=+$/, "");

    const invalidHashes: unknown[] = [
      null,
      123,
      "",
      "!",
      "a".repeat(513),
      "$2b$12$abcdefghijklmnopqrstuv",
      `$argon2id$v=16$m=19456,t=2,p=1$${validSalt}$${validTag}`,
      `$argon2id$v=19$m=019456,t=2,p=1$${validSalt}$${validTag}`,
      `$argon2id$v=19$m=19456,t=2,p=1$${validSalt}=$$${validTag}=`,
      `$argon2id$v=19$m=19456,t=2,p=17$${validSalt}$${validTag}`,
      `$argon2id$v=19$m=19456,t=17,p=1$${validSalt}$${validTag}`,
      `$argon2id$v=19$m=8,t=2,p=2$${validSalt}$${validTag}`,
      `$argon2id$v=19$m=524288,t=2,p=1$${validSalt}$${validTag}`,
      // Non-canonical trailing base64 bits on salt and tag
      `$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAB$${validTag}`,
      `$argon2id$v=19$m=19456,t=2,p=1$${validSalt}$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAE`,
      `$argon2id$v=19$m=19456,t=2,p=1$${shortSalt}$${validTag}`,
      `$argon2id$v=19$m=19456,t=2,p=1$${longSalt}$${validTag}`,
      `$argon2id$v=19$m=19456,t=2,p=1$${validSalt}$${shortTag}`,
      `$argon2id$v=19$m=19456,t=2,p=1$${validSalt}$${longTag}`,
    ];

    for (const bad of invalidHashes) {
      expect(await service.verify(bad as string, "password")).toBe(false);
    }
  });

  it.each(["", "   ", null as unknown as string])(
    "rejects invalid context %j in hash and verify",
    async (context) => {
      const service = new HashService({ secret: TEST_SECRET });
      await expect(service.hash("password", { context })).rejects.toThrow(
        "Hash context must be a non-empty string.",
      );
      await expect(
        service.verify("not-even-phc", "password", { context }),
      ).rejects.toThrow("Hash context must be a non-empty string.");
    },
  );
});
