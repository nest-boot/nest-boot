import { ConfigService } from "@nest-boot/config";

import { createSocialProvidersConfig } from "./create-social-providers-config.util.js";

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

describe("createSocialProvidersConfig", () => {
  it("should return undefined when provider config and options are not configured", () => {
    expect(createSocialProvidersConfig(createConfig(), false)).toBeUndefined();
  });

  it("should create Google and GitHub configs from ConfigService", () => {
    const configService = createConfig({
      AUTH_GOOGLE_ENABLED: "true",
      AUTH_GOOGLE_CLIENT_ID: "google-client-id",
      AUTH_GOOGLE_CLIENT_SECRET: "google-client-secret",
      AUTH_GITHUB_ENABLED: "true",
      AUTH_GITHUB_CLIENT_ID: "github-client-id",
      AUTH_GITHUB_CLIENT_SECRET: "github-client-secret",
    });

    expect(createSocialProvidersConfig(configService, false)).toEqual({
      github: {
        clientId: "github-client-id",
        clientSecret: "github-client-secret",
        disableSignUp: false,
        enabled: true,
      },
      google: {
        clientId: "google-client-id",
        clientSecret: "google-client-secret",
        disableSignUp: false,
        enabled: true,
      },
    });
  });

  it("should preserve custom providers from options", () => {
    expect(
      createSocialProvidersConfig(createConfig(), true, {
        apple: {
          clientId: "apple-client-id",
          clientSecret: "apple-client-secret",
        },
        google: {
          clientId: "google-client-id",
          clientSecret: "google-client-secret",
        },
      }),
    ).toEqual({
      apple: {
        clientId: "apple-client-id",
        clientSecret: "apple-client-secret",
      },
      google: {
        clientId: "google-client-id",
        clientSecret: "google-client-secret",
        disableSignUp: true,
      },
    });
  });
});
