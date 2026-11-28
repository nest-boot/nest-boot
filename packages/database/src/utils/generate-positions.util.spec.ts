import { generatePositions } from "./generate-positions.util.js";

describe("generatePositions", () => {
  it("returns no keys for a count of zero and rejects invalid counts", () => {
    expect(generatePositions(undefined, undefined, 0)).toEqual([]);
    for (const count of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => generatePositions(undefined, undefined, count)).toThrow(
        RangeError,
      );
    }
  });

  it.each([
    [undefined, undefined],
    [undefined, '!!"'],
    ["~", undefined],
    ["J", "K"],
  ] as const)(
    "fills a bounded or open interval in order (%s, %s)",
    (lower, upper) => {
      const count = 127;
      const keys = generatePositions(lower, upper, count);
      expect(keys).toHaveLength(count);
      expect(new Set(keys).size).toBe(count);
      expect(keys).toEqual([...keys].sort());
      expect(lower === undefined || lower < keys[0]).toBe(true);
      expect(upper === undefined || keys[count - 1] < upper).toBe(true);
      expect(keys[Math.floor(count / 2)]).toBe(
        generatePositions(lower, upper)[0],
      );
      expect(Math.max(...keys.map((key) => key.length))).toBeLessThanOrEqual(
        Math.max(lower?.length ?? 0, upper?.length ?? 0) + 7,
      );
    },
  );

  it("uses zero and one as the open boundaries", () => {
    expect(generatePositions()).toEqual(["P"]);
    expect(generatePositions(undefined, "P")).toEqual(["8P"]);
    expect(generatePositions("P")).toEqual(["gP"]);
    expect(generatePositions(undefined, '"')).toEqual(["!P"]);
    expect(generatePositions("~")).toEqual(["~P"]);
  });

  it("computes a midpoint across different key lengths and carries", () => {
    expect(generatePositions("A", 'A"')).toEqual(["A!P"]);
    expect(generatePositions("P", "~")).toEqual(["g"]);
    expect(generatePositions("O~", 'P"')).toEqual(["P"]);
  });

  it("preserves common prefix digits and implicit zeros", () => {
    const prefix = "~!".repeat(80);
    expect(generatePositions(prefix + "J", prefix + "K")).toEqual([
      prefix + "JP",
    ]);
    expect(generatePositions(undefined, '!!!"')).toEqual(["!!!!P"]);
  });

  it("drops trailing zero digits from a long midpoint", () => {
    const lower = "O" + "~".repeat(128);
    const upper = "P" + "!".repeat(127) + '"';
    expect(generatePositions(lower, upper)).toEqual(["P"]);
  });

  it("extends the key through repeated insertions at the same anchor", () => {
    let upper = "K";
    for (let attempt = 0; attempt < 512; attempt++) {
      const [position] = generatePositions("J", upper);
      expect("J" < position && position < upper).toBe(true);
      expect(position.trim()).toBe(position);
      expect(position.endsWith("!")).toBe(false);
      upper = position;
    }
    expect(upper).toHaveLength(513);
  });

  it("rejects unordered bounds and noncanonical keys", () => {
    expect(() => generatePositions("J", "J")).toThrow(RangeError);
    expect(() => generatePositions("K", "J")).toThrow(RangeError);
    expect(() => generatePositions(undefined, "J!")).toThrow(RangeError);
    expect(() => generatePositions(undefined, " J")).toThrow(RangeError);
    expect(() => generatePositions(undefined, "J ")).toThrow(RangeError);
    expect(() => generatePositions("J\n")).toThrow(RangeError);
  });
});
