import { ConfigService } from "@nest-boot/config";

import { hasSocialProviderCredentialEnvConfig } from "./has-social-provider-credential-env-config.util.js";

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

describe("hasSocialProviderCredentialEnvConfig", () => {
  it("should return false when only disable signup config is set", () => {
    expect(
      hasSocialProviderCredentialEnvConfig(
        createConfig({ AUTH_GOOGLE_DISABLE_SIGN_UP: "true" }),
        "google",
      ),
    ).toBe(false);
  });

  it("should return false when only enabled config is set", () => {
    expect(
      hasSocialProviderCredentialEnvConfig(
        createConfig({ AUTH_GOOGLE_ENABLED: "true" }),
        "google",
      ),
    ).toBe(false);
  });

  it.each([
    ["github", "AUTH_GITHUB_CLIENT_ID"],
    ["github", "AUTH_GITHUB_CLIENT_SECRET"],
    ["google", "AUTH_GOOGLE_CLIENT_ID"],
    ["google", "AUTH_GOOGLE_CLIENT_SECRET"],
  ] as const)(
    "should return true when %s credential %s is configured",
    (provider, name) => {
      expect(
        hasSocialProviderCredentialEnvConfig(
          createConfig({ [name]: "" }),
          provider,
        ),
      ).toBe(true);
    },
  );
});
