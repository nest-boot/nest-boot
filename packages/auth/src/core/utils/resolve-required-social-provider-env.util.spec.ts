import { ConfigService } from "@nest-boot/config";

import { resolveRequiredSocialProviderEnv } from "./resolve-required-social-provider-env.util.js";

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

describe("resolveRequiredSocialProviderEnv", () => {
  it("should return the configured value", () => {
    expect(
      resolveRequiredSocialProviderEnv(
        createConfig({ AUTH_GOOGLE_CLIENT_ID: "google-client-id" }),
        "google",
        "clientId",
      ),
    ).toBe("google-client-id");
  });

  it.each([undefined, ""])("should reject missing values", (value) => {
    const configService = createConfig(
      value === undefined ? {} : { AUTH_GITHUB_CLIENT_SECRET: value },
    );

    expect(() =>
      resolveRequiredSocialProviderEnv(configService, "github", "clientSecret"),
    ).toThrow("AUTH_GITHUB_CLIENT_SECRET");
  });
});
