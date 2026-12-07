import { ConfigService } from "@nest-boot/config";

import { createSocialProviderConfig } from "./create-social-provider-config.util.js";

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

describe("createSocialProviderConfig", () => {
  it("should return undefined when provider config and options are not configured", () => {
    expect(
      createSocialProviderConfig(createConfig(), "google", false),
    ).toBeUndefined();
  });

  it("should return undefined when only provider signup disable is configured", () => {
    expect(
      createSocialProviderConfig(
        createConfig({ AUTH_GOOGLE_DISABLE_SIGN_UP: "true" }),
        "google",
        false,
      ),
    ).toBeUndefined();
  });

  it("should return undefined when provider credentials are configured but enabled is unset", () => {
    const configService = createConfig({
      AUTH_GOOGLE_CLIENT_ID: "google-client-id",
      AUTH_GOOGLE_CLIENT_SECRET: "google-client-secret",
    });

    expect(
      createSocialProviderConfig(configService, "google", false),
    ).toBeUndefined();
  });

  it("should create Google config from ConfigService", () => {
    const configService = createConfig({
      AUTH_GOOGLE_ENABLED: "true",
      AUTH_GOOGLE_CLIENT_ID: "google-client-id",
      AUTH_GOOGLE_CLIENT_SECRET: "google-client-secret",
    });

    expect(createSocialProviderConfig(configService, "google", false)).toEqual({
      clientId: "google-client-id",
      clientSecret: "google-client-secret",
      disableSignUp: false,
      enabled: true,
    });
  });

  it("should enable provider when provider enabled config is true", () => {
    const configService = createConfig({
      AUTH_GOOGLE_CLIENT_ID: "google-client-id",
      AUTH_GOOGLE_CLIENT_SECRET: "google-client-secret",
      AUTH_GOOGLE_ENABLED: "true",
    });

    expect(createSocialProviderConfig(configService, "google", false)).toEqual({
      clientId: "google-client-id",
      clientSecret: "google-client-secret",
      disableSignUp: false,
      enabled: true,
    });
  });

  it("should disable provider when provider enabled config is false", () => {
    expect(
      createSocialProviderConfig(
        createConfig({ AUTH_GOOGLE_ENABLED: "false" }),
        "google",
        false,
        {
          clientId: "option-client-id",
          clientSecret: "option-client-secret",
          enabled: true,
        },
      ),
    ).toEqual({
      clientId: "option-client-id",
      clientSecret: "option-client-secret",
      enabled: false,
    });
  });

  it("should not override option credentials when provider enabled config is unset", () => {
    const configService = createConfig({
      AUTH_GOOGLE_CLIENT_ID: "env-client-id",
      AUTH_GOOGLE_CLIENT_SECRET: "env-client-secret",
    });

    expect(
      createSocialProviderConfig(configService, "google", false, {
        clientId: "option-client-id",
        clientSecret: "option-client-secret",
      }),
    ).toEqual({
      clientId: "option-client-id",
      clientSecret: "option-client-secret",
    });
  });

  it("should not override option credentials when provider enabled config is false", () => {
    const configService = createConfig({
      AUTH_GOOGLE_ENABLED: "false",
      AUTH_GOOGLE_CLIENT_ID: "env-client-id",
      AUTH_GOOGLE_CLIENT_SECRET: "env-client-secret",
    });

    expect(
      createSocialProviderConfig(configService, "google", false, {
        clientId: "option-client-id",
        clientSecret: "option-client-secret",
      }),
    ).toEqual({
      clientId: "option-client-id",
      clientSecret: "option-client-secret",
      enabled: false,
    });
  });

  it("should reject enabled provider config without credentials or options", () => {
    expect(() =>
      createSocialProviderConfig(
        createConfig({ AUTH_GOOGLE_ENABLED: "true" }),
        "google",
        false,
      ),
    ).toThrow("AUTH_GOOGLE_CLIENT_ID");
  });

  it("should create GitHub config from ConfigService", () => {
    const configService = createConfig({
      AUTH_GITHUB_ENABLED: "true",
      AUTH_GITHUB_CLIENT_ID: "github-client-id",
      AUTH_GITHUB_CLIENT_SECRET: "github-client-secret",
      AUTH_GITHUB_DISABLE_SIGN_UP: "true",
    });

    expect(createSocialProviderConfig(configService, "github", false)).toEqual({
      clientId: "github-client-id",
      clientSecret: "github-client-secret",
      disableSignUp: true,
      enabled: true,
    });
  });

  it("should merge options without dropping signup disable flags", () => {
    expect(
      createSocialProviderConfig(createConfig(), "google", true, {
        clientId: "option-client-id",
        clientSecret: "option-client-secret",
        scope: ["email"],
      }),
    ).toEqual({
      clientId: "option-client-id",
      clientSecret: "option-client-secret",
      disableSignUp: true,
      scope: ["email"],
    });
  });

  it("should apply provider signup disable config without requiring credentials when options are configured", () => {
    expect(
      createSocialProviderConfig(
        createConfig({ AUTH_GOOGLE_DISABLE_SIGN_UP: "true" }),
        "google",
        false,
        {
          clientId: "option-client-id",
          clientSecret: "option-client-secret",
        },
      ),
    ).toEqual({
      clientId: "option-client-id",
      clientSecret: "option-client-secret",
      disableSignUp: true,
    });
  });

  it("should prefer provider ConfigService credentials over option credentials", () => {
    const configService = createConfig({
      AUTH_GOOGLE_ENABLED: "true",
      AUTH_GOOGLE_CLIENT_ID: "env-client-id",
      AUTH_GOOGLE_CLIENT_SECRET: "env-client-secret",
    });

    expect(
      createSocialProviderConfig(configService, "google", false, {
        clientId: "option-client-id",
        clientSecret: "option-client-secret",
      }),
    ).toEqual({
      clientId: "env-client-id",
      clientSecret: "env-client-secret",
      disableSignUp: false,
      enabled: true,
    });
  });

  it("should preserve lazy provider configuration introduced by Better Auth 1.7", async () => {
    const configService = createConfig({ AUTH_GOOGLE_DISABLE_SIGN_UP: "true" });
    const resolveOptions = vi.fn(() =>
      Promise.resolve({
        clientId: "option-client-id",
        clientSecret: "option-client-secret",
      }),
    );
    const config = createSocialProviderConfig(
      configService,
      "google",
      false,
      resolveOptions,
    );

    expect(config).toEqual(expect.any(Function));
    await expect((config as () => Promise<unknown>)()).resolves.toEqual({
      clientId: "option-client-id",
      clientSecret: "option-client-secret",
      disableSignUp: true,
    });
    expect(resolveOptions).toHaveBeenCalledTimes(1);
  });
});
