import { describe, expect, it } from "vitest";

import { formatCurrencyMinorUnits } from "./format-currency-minor-units.util.js";
import { parseCurrencyMinorUnits } from "./parse-currency-minor-units.util.js";

describe("formatCurrencyMinorUnits", () => {
  it("formats 2-decimal, 0-decimal, and 3-decimal ISO 4217 currencies and round-trips with parseCurrencyMinorUnits", () => {
    expect(formatCurrencyMinorUnits(1999n, "USD")).toBe("19.99");
    expect(formatCurrencyMinorUnits(5n, "eur")).toBe("0.05");
    expect(formatCurrencyMinorUnits(3000n, "JPY")).toBe("3000");
    expect(formatCurrencyMinorUnits(1500n, "KWD")).toBe("1.500");

    expect(
      parseCurrencyMinorUnits(formatCurrencyMinorUnits(2500n, "USD"), "USD"),
    ).toBe("2500");
    expect(
      parseCurrencyMinorUnits(formatCurrencyMinorUnits(3000n, "JPY"), "JPY"),
    ).toBe("3000");
  });

  it("rejects negative or non-integer minor unit inputs", () => {
    expect(() => formatCurrencyMinorUnits(-1n, "USD")).toThrow(RangeError);
    expect(() => formatCurrencyMinorUnits(1.5, "USD")).toThrow(RangeError);
    expect(() => formatCurrencyMinorUnits("12.34", "USD")).toThrow(RangeError);
  });
});
