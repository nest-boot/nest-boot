import { ConfigService } from "@nest-boot/config";

import { isEnvTrue } from "./is-env-true.util.js";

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

describe("isEnvTrue", () => {
  it("should return true when the configured value is true", () => {
    expect(
      isEnvTrue(createConfig({ TEST_ENV_BOOLEAN: "true" }), "TEST_ENV_BOOLEAN"),
    ).toBe(true);
    expect(
      isEnvTrue(createConfig({ TEST_ENV_BOOLEAN: true }), "TEST_ENV_BOOLEAN"),
    ).toBe(true);
  });

  it.each(["false", "1", "TRUE", "", false])(
    "should return false for %s",
    (value) => {
      expect(
        isEnvTrue(
          createConfig({ TEST_ENV_BOOLEAN: value }),
          "TEST_ENV_BOOLEAN",
        ),
      ).toBe(false);
    },
  );

  it("should return false when the configured value is unset", () => {
    expect(isEnvTrue(createConfig(), "TEST_ENV_BOOLEAN")).toBe(false);
  });
});
