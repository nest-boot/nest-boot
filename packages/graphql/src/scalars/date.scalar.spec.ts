import { Kind } from "graphql";

import { GraphQLDate } from "../index.js";

describe("GraphQLDate", () => {
  it.each(["0001-01-01", "2000-02-29", "2026-12-09", "9999-12-31"])(
    "preserves %s in variables, literals, and results",
    (value) => {
      expect(GraphQLDate.coerceInputValue(value)).toBe(value);
      expect(
        GraphQLDate.coerceInputLiteral?.({ kind: Kind.STRING, value }),
      ).toBe(value);
      expect(GraphQLDate.coerceOutputValue(value)).toBe(value);
    },
  );

  it.each([
    "0000-01-01",
    "1900-02-29",
    "2026-04-31",
    "2026-12-9",
    "2026-12-09T00:00:00Z",
    "2026-12-09\n",
  ])("rejects %j in variables, literals, and results", (value) => {
    expect(() => GraphQLDate.coerceInputValue(value)).toThrow("YYYY-MM-DD");
    expect(() =>
      GraphQLDate.coerceInputLiteral?.({ kind: Kind.STRING, value }),
    ).toThrow("YYYY-MM-DD");
    expect(() => GraphQLDate.coerceOutputValue(value)).toThrow("YYYY-MM-DD");
  });

  it("rejects numbers and JavaScript Date objects", () => {
    expect(() => GraphQLDate.coerceInputValue(20261209)).toThrow("YYYY-MM-DD");
    expect(() =>
      GraphQLDate.coerceInputLiteral?.({ kind: Kind.INT, value: "20261209" }),
    ).toThrow("YYYY-MM-DD");
    expect(() => GraphQLDate.coerceOutputValue(new Date("2026-12-09"))).toThrow(
      "YYYY-MM-DD",
    );
  });
});
