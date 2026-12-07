import { ConfigService } from "@nest-boot/config";

import { resolveOidcPrompt } from "./resolve-oidc-prompt.util.js";

/**
 * Builds an isolated `ConfigService` instance for unit tests.
 * @param values - Configuration entries.
 * @returns Isolated `ConfigService` instance.
 */
function createConfig(values: Record<string, unknown> = {}): ConfigService {
  const configService = new ConfigService(values);
  Reflect.set(configService, "skipProcessEnv", true);
  return configService;
}

describe("resolveOidcPrompt", () => {
  it("should return undefined when AUTH_OIDC_PROMPT is unset", () => {
    expect(resolveOidcPrompt(createConfig())).toBeUndefined();
  });

  it.each([
    "none",
    "login",
    "create",
    "consent",
    "select_account",
    "select_account consent",
    "login consent",
  ])("should return supported prompt %s", (prompt) => {
    expect(resolveOidcPrompt(createConfig({ AUTH_OIDC_PROMPT: prompt }))).toBe(
      prompt,
    );
  });

  it("should reject unsupported prompt values", () => {
    expect(() =>
      resolveOidcPrompt(createConfig({ AUTH_OIDC_PROMPT: "invalid" })),
    ).toThrow("AUTH_OIDC_PROMPT");
  });
});
