import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { createSocialProvidersConfig } from "./create-social-providers-config.util.js";

describe("createSocialProvidersConfig", () => {
  it("should return undefined when provider config and options are not configured", () => {
    expect(
      createSocialProvidersConfig(createConfigStub(), false),
    ).toBeUndefined();
  });

  it("should create Google and GitHub configs from ConfigService", () => {
    const configService = createConfigStub({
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
      createSocialProvidersConfig(createConfigStub(), true, {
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
