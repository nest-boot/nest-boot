import { ConfigService } from "@nest-boot/config";

import { resolveRequiredOidcEnv } from "./resolve-required-oidc-env.util.js";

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

describe("resolveRequiredOidcEnv", () => {
  it("should return the configured value", () => {
    expect(
      resolveRequiredOidcEnv(
        createConfig({ AUTH_OIDC_CLIENT_ID: "client-id" }),
        "AUTH_OIDC_CLIENT_ID",
      ),
    ).toBe("client-id");
  });

  it.each([undefined, ""])("should reject missing values", (value) => {
    const configService = createConfig(
      value === undefined ? {} : { AUTH_OIDC_CLIENT_ID: value },
    );

    expect(() =>
      resolveRequiredOidcEnv(configService, "AUTH_OIDC_CLIENT_ID"),
    ).toThrow("AUTH_OIDC_CLIENT_ID");
  });
});
