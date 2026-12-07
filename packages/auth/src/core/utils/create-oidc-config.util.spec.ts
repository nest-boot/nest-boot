import { ConfigService } from "@nest-boot/config";

import { createOidcConfig } from "./create-oidc-config.util.js";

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

describe("createOidcConfig", () => {
  it("should return undefined when OIDC config is not set", () => {
    expect(createOidcConfig(createConfig(), false)).toBeUndefined();
  });

  it("should return undefined when OIDC credentials are configured but AUTH_OIDC_ENABLED is unset", () => {
    const configService = createConfig({
      AUTH_OIDC_CLIENT_ID: "client-id",
      AUTH_OIDC_CLIENT_SECRET: "client-secret",
      AUTH_OIDC_DISCOVERY_URL:
        "https://oidc.example.com/.well-known/openid-configuration",
    });

    expect(createOidcConfig(configService, false)).toBeUndefined();
  });

  it("should return undefined when AUTH_OIDC_ENABLED is false", () => {
    const configService = createConfig({
      AUTH_OIDC_ENABLED: "false",
      AUTH_OIDC_CLIENT_ID: "client-id",
      AUTH_OIDC_CLIENT_SECRET: "client-secret",
      AUTH_OIDC_DISCOVERY_URL:
        "https://oidc.example.com/.well-known/openid-configuration",
    });

    expect(createOidcConfig(configService, false)).toBeUndefined();
  });

  it("should create OIDC config from ConfigService", () => {
    const configService = createConfig({
      AUTH_OIDC_ENABLED: "true",
      AUTH_OIDC_CLIENT_ID: "client-id",
      AUTH_OIDC_CLIENT_SECRET: "client-secret",
      AUTH_OIDC_DISCOVERY_URL:
        "https://oidc.example.com/.well-known/openid-configuration",
      AUTH_OIDC_PROMPT: "login",
      AUTH_OIDC_SCOPES: "openid, email,",
    });

    expect(createOidcConfig(configService, false)).toEqual({
      clientId: "client-id",
      clientSecret: "client-secret",
      disableSignUp: false,
      discoveryUrl: "https://oidc.example.com/.well-known/openid-configuration",
      prompt: "login",
      providerId: "oidc",
      scopes: ["openid", "email"],
    });
  });

  it.each([
    "AUTH_OIDC_CLIENT_ID",
    "AUTH_OIDC_CLIENT_SECRET",
    "AUTH_OIDC_DISCOVERY_URL",
  ])("rejects missing %s when OIDC is enabled", (envName) => {
    const configService = createConfig({
      AUTH_OIDC_ENABLED: "true",
      AUTH_OIDC_CLIENT_ID: "client-id",
      AUTH_OIDC_CLIENT_SECRET: "client-secret",
      AUTH_OIDC_DISCOVERY_URL:
        "https://oidc.example.com/.well-known/openid-configuration",
      [envName]: "",
    });

    expect(() => createOidcConfig(configService, false)).toThrow(envName);
  });

  it("should use default scopes and global signup disable", () => {
    const configService = createConfig({
      AUTH_OIDC_ENABLED: "true",
      AUTH_OIDC_CLIENT_ID: "client-id",
      AUTH_OIDC_CLIENT_SECRET: "client-secret",
      AUTH_OIDC_DISCOVERY_URL:
        "https://oidc.example.com/.well-known/openid-configuration",
    });

    expect(createOidcConfig(configService, true)).toEqual(
      expect.objectContaining({
        disableSignUp: true,
        scopes: ["openid", "profile", "email"],
      }),
    );
  });

  it("should disable signup when AUTH_OIDC_DISABLE_SIGN_UP is true", () => {
    const configService = createConfig({
      AUTH_OIDC_ENABLED: "true",
      AUTH_OIDC_CLIENT_ID: "client-id",
      AUTH_OIDC_CLIENT_SECRET: "client-secret",
      AUTH_OIDC_DISCOVERY_URL:
        "https://oidc.example.com/.well-known/openid-configuration",
      AUTH_OIDC_DISABLE_SIGN_UP: "true",
    });

    expect(createOidcConfig(configService, false)).toEqual(
      expect.objectContaining({
        disableSignUp: true,
      }),
    );
  });
});
