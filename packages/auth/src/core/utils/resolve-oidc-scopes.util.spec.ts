import { ConfigService } from "@nest-boot/config";

import { resolveOidcScopes } from "./resolve-oidc-scopes.util.js";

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

describe("resolveOidcScopes", () => {
  it("should return default scopes when AUTH_OIDC_SCOPES is unset", () => {
    expect(resolveOidcScopes(createConfig())).toEqual([
      "openid",
      "profile",
      "email",
    ]);
  });

  it("should trim comma-separated scopes and drop blanks", () => {
    expect(
      resolveOidcScopes(
        createConfig({ AUTH_OIDC_SCOPES: "openid, profile, email," }),
      ),
    ).toEqual(["openid", "profile", "email"]);
  });
});
