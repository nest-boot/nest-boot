import { ConfigService } from "./config.service.js";

describe("ConfigService environment flags", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["production", true, false, false],
    ["development", false, true, false],
    ["test", false, false, false],
    ["testing", false, false, true],
    ["staging", false, false, false],
    ["", false, true, false],
    [undefined, false, true, false],
  ] as const)(
    "identifies NODE_ENV=%s independently of debug mode",
    (nodeEnv, production, development, testing) => {
      vi.stubEnv("NODE_ENV", nodeEnv);
      vi.stubEnv("DEBUG", "true");

      for (const config of [ConfigService, ConfigService.instance]) {
        expect(config.isProduction).toBe(production);
        expect(config.isDevelopment).toBe(development);
        expect(config.isTesting).toBe(testing);
      }
    },
  );

  it.each([
    ["production", undefined, false],
    ["development", undefined, true],
    [undefined, undefined, true],
    ["production", "true", true],
    ["production", "false", false],
    ["production", "1", false],
    ["development", "false", false],
    ["testing", "false", false],
    [undefined, "false", false],
    ["development", "FALSE", true],
  ] as const)(
    "with NODE_ENV=%s and DEBUG=%s resolves isDebug to %s",
    (nodeEnv, debug, expected) => {
      vi.stubEnv("NODE_ENV", nodeEnv);
      vi.stubEnv("DEBUG", debug);

      expect(ConfigService.isDebug).toBe(expected);
      expect(ConfigService.instance.isDebug).toBe(expected);
    },
  );
});
