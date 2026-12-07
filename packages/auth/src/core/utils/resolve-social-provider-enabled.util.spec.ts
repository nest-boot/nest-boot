import { ConfigService } from "@nest-boot/config";

import { resolveSocialProviderEnabled } from "./resolve-social-provider-enabled.util.js";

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

describe("resolveSocialProviderEnabled", () => {
  it("should return false when provider enabled config is unset", () => {
    expect(resolveSocialProviderEnabled(createConfig(), "google")).toBe(false);
  });

  it.each([
    ["true", true],
    [true, true],
    ["false", false],
    [false, false],
    ["1", false],
  ] as const)("should parse %s as %s", (value, expected) => {
    expect(
      resolveSocialProviderEnabled(
        createConfig({ AUTH_GOOGLE_ENABLED: value }),
        "google",
      ),
    ).toBe(expected);
  });
});
