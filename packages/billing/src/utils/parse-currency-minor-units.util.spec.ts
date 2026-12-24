import { describe, expect, it } from "vitest";

import { parseCurrencyMinorUnits } from "./parse-currency-minor-units.util.js";

describe("parseCurrencyMinorUnits", () => {
  it("parses 2-decimal, 0-decimal, and 3-decimal ISO 4217 display amounts", () => {
    expect(parseCurrencyMinorUnits("19.99", "USD")).toBe("1999");
    expect(parseCurrencyMinorUnits("9.9", "EUR")).toBe("990");
    expect(parseCurrencyMinorUnits("1000", "JPY")).toBe("1000");
    expect(parseCurrencyMinorUnits("4.250", "KWD")).toBe("4250");
  });

  it("throws on malformed amount strings", () => {
    expect(() => parseCurrencyMinorUnits("invalid", "USD")).toThrow(RangeError);
  });
});
