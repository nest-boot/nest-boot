import { describe, expect, it } from "vitest";

import { formatAtomicCredits } from "./format-atomic-credits.util.js";
import { toAtomicCredits } from "./to-atomic-credits.util.js";

describe("toAtomicCredits & formatAtomicCredits", () => {
  it("converts display Credits and decimal strings without floating-point drift", () => {
    expect(toAtomicCredits(1000, 6)).toBe(1_000_000_000n);
    expect(toAtomicCredits("19.99", 6)).toBe(19_990_000n);
    expect(toAtomicCredits(0.000005, 6)).toBe(5n);
    expect(toAtomicCredits(42_000n, 6)).toBe(42_000n);
    expect(toAtomicCredits(250, 0)).toBe(250n);
  });

  it("rejects fractional values when scale is 0 and invalid inputs", () => {
    expect(() => toAtomicCredits("1.5", 0)).toThrow(RangeError);
    expect(() => toAtomicCredits("abc", 6)).toThrow(RangeError);
    expect(() => toAtomicCredits(10, 25)).toThrow(RangeError);
  });

  it("formats atomic Credit units into clean human-readable strings", () => {
    expect(formatAtomicCredits(1_000_000_000n, 6)).toBe("1000");
    expect(formatAtomicCredits(19_990_000n, 6)).toBe("19.99");
    expect(formatAtomicCredits(-500_000n, 6)).toBe("-0.5");
    expect(formatAtomicCredits(0n, 6)).toBe("0");
    expect(formatAtomicCredits(125n, 0)).toBe("125");
  });
});
