import { estimateEntropy } from "./estimate-entropy.util.js";

describe("estimateEntropy", () => {
  it("returns 0 for empty or single-character-alphabet strings", () => {
    expect(estimateEntropy("")).toBe(0);
    expect(estimateEntropy("aaaa")).toBe(0);
  });

  it("scales linearly with length without overflowing on long high-entropy secrets", () => {
    const lowEntropy = estimateEntropy("aab");
    const highEntropy = estimateEntropy("abc");
    expect(lowEntropy).toBeGreaterThan(0);
    expect(highEntropy).toBeGreaterThan(lowEntropy);

    const alphabet =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const longSecret = alphabet.repeat(4);
    const bits = estimateEntropy(longSecret);
    expect(Number.isFinite(bits)).toBe(true);
    expect(bits).toBe(256 * 6);
  });
});
