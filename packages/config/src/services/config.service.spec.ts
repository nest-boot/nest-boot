import * as fc from "fast-check";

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
    ["development", undefined, false],
    [undefined, undefined, false],
    ["production", "true", true],
    ["production", "false", false],
    ["production", "1", true],
    ["development", "0", false],
    ["development", "app:*", false],
    ["development", "false", false],
    ["testing", "false", false],
    [undefined, "false", false],
    ["development", "TRUE", true],
    ["production", "  TrUe\t", true],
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

describe("ConfigService typed settings", () => {
  const whitespace = fc.constantFrom("", " ", "\t", "\r\n", " \t ", "\u00a0");

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["true", true],
    ["1", true],
    ["false", false],
    ["0", false],
    ["  tRuE ", true],
    ["\tFALSE\n", false],
    [" 1 ", true],
    [" 0 ", false],
  ] as const)("reads %s as %s", (raw, expected) => {
    vi.stubEnv("NB_FLAG", raw);
    for (const config of [ConfigService, ConfigService.instance]) {
      expect(config.getBoolean("NB_FLAG", !expected)).toBe(expected);
      expect(config.getBooleanOrThrow("NB_FLAG")).toBe(expected);
    }
  });

  it.each([
    ["0", 0],
    [" +42 ", 42],
    ["\t-2.5\n", -2.5],
    [" -1e+3 ", -1000],
    ["1e3", 1000],
  ] as const)("reads the finite number %s", (raw, expected) => {
    vi.stubEnv("NB_NUMBER", raw);
    for (const config of [ConfigService, ConfigService.instance]) {
      expect(config.getNumber("NB_NUMBER", 42)).toBe(expected);
      expect(config.getNumberOrThrow("NB_NUMBER")).toBe(expected);
    }
  });

  it("round-trips signed finite numbers with surrounding whitespace", async () => {
    await fc.assert(
      fc.property(
        fc.double({ noNaN: true, noDefaultInfinity: true }),
        whitespace,
        whitespace,
        (value, before, after) => {
          const sign = value < 0 || Object.is(value, -0) ? "-" : "+";
          vi.stubEnv("NB_NUMBER", `${before}${sign}${Math.abs(value)}${after}`);
          expect(ConfigService.getNumberOrThrow("NB_NUMBER")).toBe(value);
        },
      ),
      {
        examples: [
          [-0, "", ""],
          [Number.MIN_VALUE, " ", "\t"],
          [Number.MAX_VALUE, "\n", " "],
        ],
      },
    );
  });

  it("never parses non-finite numbers", async () => {
    await fc.assert(
      fc.property(fc.string(), (raw) => {
        vi.stubEnv("NB_VALUE", raw);
        const number = ConfigService.getNumber("NB_VALUE");
        if (number !== undefined) {
          expect(Number.isFinite(number)).toBe(true);
        }
      }),
    );
  });

  it("accepts only boolean tokens with optional surrounding whitespace and mixed case", async () => {
    const token = fc.mixedCase(fc.constantFrom("true", "false", "1", "0"));
    const padded = fc
      .tuple(whitespace, token, whitespace)
      .map((parts) => parts.join(""));
    await fc.assert(
      fc.property(fc.oneof(fc.string(), padded), (raw) => {
        vi.stubEnv("NB_VALUE", raw);
        const match = /^\s*(true|false|1|0)\s*$/i.exec(raw);
        const expected = match ? /^(true|1)$/i.test(match[1]) : undefined;
        expect(ConfigService.getBoolean("NB_VALUE")).toBe(expected);
      }),
      {
        examples: [
          ["TRUE"],
          [" false "],
          ["tr ue"],
          ["yes"],
          ["no"],
          ["on"],
          ["off"],
          ["1.0"],
          ["2"],
        ],
      },
    );
  });

  it.each([
    undefined,
    "",
    "  ",
    "NaN",
    "Infinity",
    "-Infinity",
    "1e309",
    "2px",
    "1 2",
    "+",
    "-",
    "- 2",
  ])("handles missing or invalid typed settings (%s)", (raw) => {
    vi.stubEnv("NB_VALUE", raw);
    for (const config of [ConfigService, ConfigService.instance]) {
      expect(config.getNumber("NB_VALUE")).toBeUndefined();
      expect(config.getBoolean("NB_VALUE")).toBeUndefined();
      expect(config.getNumber("NB_VALUE", 0)).toBe(0);
      expect(config.getBoolean("NB_VALUE", false)).toBe(false);
      expect(config.getNumberOrThrow("NB_VALUE", 10)).toBe(10);
      expect(config.getBooleanOrThrow("NB_VALUE", true)).toBe(true);
      expect(() => config.getNumberOrThrow("NB_VALUE")).toThrow(/NB_VALUE/);
      expect(() => config.getBooleanOrThrow("NB_VALUE")).toThrow(/NB_VALUE/);
    }
  });
});
