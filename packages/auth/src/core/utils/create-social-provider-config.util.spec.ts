import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { createSocialProviderConfig } from "./create-social-provider-config.util.js";

describe("createSocialProviderConfig", () => {
  it("should return undefined when provider config and options are not configured", () => {
    expect(
      createSocialProviderConfig(createConfigStub(), "google", false),
    ).toBeUndefined();
  });

  it("should return undefined when only provider signup disable is configured", () => {
    expect(
      createSocialProviderConfig(
        createConfigStub({ AUTH_GOOGLE_DISABLE_SIGN_UP: "true" }),
        "google",
        false,
      ),
    ).toBeUndefined();
  });

  it("should return undefined when provider credentials are configured but enabled is unset", () => {
    const configService = createConfigStub({
      AUTH_GOOGLE_CLIENT_ID: "google-client-id",
      AUTH_GOOGLE_CLIENT_SECRET: "google-client-secret",
    });

    expect(
      createSocialProviderConfig(configService, "google", false),
    ).toBeUndefined();
  });

  it("should create Google config from ConfigService", () => {
    const configService = createConfigStub({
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

  it.each(["false", "1"])(
    "disables the provider when the enabled setting is %s",
    (value) => {
      expect(
        createSocialProviderConfig(
          createConfigStub({ AUTH_GOOGLE_ENABLED: value }),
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
    },
  );

  it("should not override option credentials when provider enabled config is unset", () => {
    const configService = createConfigStub({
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
    const configService = createConfigStub({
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
        createConfigStub({ AUTH_GOOGLE_ENABLED: "true" }),
        "google",
        false,
      ),
    ).toThrow("AUTH_GOOGLE_CLIENT_ID");
  });

  it("should create GitHub config from ConfigService", () => {
    const configService = createConfigStub({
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
      createSocialProviderConfig(createConfigStub(), "google", true, {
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
        createConfigStub({ AUTH_GOOGLE_DISABLE_SIGN_UP: "true" }),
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
    const configService = createConfigStub({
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
    const configService = createConfigStub({
      AUTH_GOOGLE_DISABLE_SIGN_UP: "true",
    });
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

describe("GitLab issuer", () => {
  const options = {
    clientId: "id",
    clientSecret: "secret",
    issuer: "https://gitlab.example.org",
  };
  it("uses the self-managed issuer with explicitly enabled GitLab credentials", () => {
    const config = createConfigStub({
      AUTH_GITLAB_ENABLED: "true",
      AUTH_GITLAB_ISSUER: "https://gitlab.example.net",
    });
    expect(
      createSocialProviderConfig(config, "gitlab", false, options),
    ).toMatchObject({ ...options, issuer: "https://gitlab.example.net" });
  });
  it("preserves an explicit issuer when the environment provider is inactive", () => {
    expect(
      createSocialProviderConfig(
        createConfigStub({ AUTH_GITLAB_ISSUER: "https://gitlab.example.net" }),
        "gitlab",
        false,
        options,
      ),
    ).toEqual(options);
  });
  it("uses the native GitLab.com default without an issuer", () => {
    const config = createConfigStub({
      AUTH_GITLAB_ENABLED: "true",
      AUTH_GITLAB_CLIENT_ID: "id",
      AUTH_GITLAB_CLIENT_SECRET: "secret",
    });
    expect(
      createSocialProviderConfig(config, "gitlab", false),
    ).not.toHaveProperty("issuer");
  });
});
