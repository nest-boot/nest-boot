import { ConfigService } from "./config.service.js";

describe("ConfigService.debug", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["production", undefined, false],
    ["development", undefined, true],
    [undefined, undefined, true],
    ["production", "true", true],
    ["production", "false", false],
    ["production", "1", false],
    ["development", "false", true],
  ] as const)(
    "with NODE_ENV=%s and DEBUG=%s returns %s",
    (nodeEnv, debug, expected) => {
      vi.stubEnv("NODE_ENV", nodeEnv);
      vi.stubEnv("DEBUG", debug);

      expect(ConfigService.debug).toBe(expected);
      expect(ConfigService.instance.debug).toBe(expected);
    },
  );
});
