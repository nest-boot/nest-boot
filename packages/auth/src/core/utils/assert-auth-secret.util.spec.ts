import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { assertAuthSecret } from "./assert-auth-secret.util.js";
import { resolveAuthModuleOptions } from "./resolve-auth-module-options.util.js";

describe("assertAuthSecret", () => {
  const secret =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_abcdefghijklmnopqrstuvwxyz";

  it("prefers explicit module secret over AUTH_SECRET and APP_SECRET during option resolution", () => {
    const configService = createConfigStub({
      AUTH_SECRET:
        "AUTHabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_",
    });

    const resolved = resolveAuthModuleOptions({ secret }, configService);
    expect(assertAuthSecret(resolved.secret)).toBe(secret);
  });

  it("falls back to AUTH_SECRET and APP_SECRET config values during option resolution", () => {
    expect(
      resolveAuthModuleOptions({}, createConfigStub({ AUTH_SECRET: secret }))
        .secret,
    ).toBe(secret);
    expect(
      resolveAuthModuleOptions({}, createConfigStub({ APP_SECRET: secret }))
        .secret,
    ).toBe(secret);
  });

  it("rejects missing, short, or low-entropy secrets", () => {
    expect(() => assertAuthSecret(undefined)).toThrow(
      "Auth secret is required",
    );
    expect(() => assertAuthSecret("short")).toThrow(
      "Auth secret must be at least 32 characters long",
    );
    expect(() => assertAuthSecret("a".repeat(32))).toThrow(
      "Auth secret appears low-entropy",
    );
  });
});
