import { GraphQLISODateTime, GraphQLTimestamp } from "@nest-boot/graphql";
import { GraphQLError, parseConstValue } from "graphql";

const iso = "2025-05-02T10:30:00.000Z";
const date = new Date(iso);

describe.each([GraphQLISODateTime, GraphQLTimestamp])("$name", (scalar) => {
  it("round-trips variables and schema defaults", () => {
    for (const value of [iso, date, date.getTime()]) {
      expect(scalar.coerceInputValue(value)).toEqual(date);
      expect(scalar.coerceOutputValue(value)).toBe(
        scalar === GraphQLTimestamp ? date.getTime() : iso,
      );
    }
  });

  it("rejects invalid values during parsing and serialization", () => {
    for (const value of ["invalid", {}, [iso], new Date(Number.NaN)]) {
      expect(() => scalar.coerceInputValue(value)).toThrow(GraphQLError);
      expect(() => scalar.coerceOutputValue(value)).toThrow(GraphQLError);
    }
  });

  it("accepts string literals and rejects invalid literal kinds", () => {
    expect(
      scalar.coerceInputLiteral?.(parseConstValue(JSON.stringify(iso))),
    ).toEqual(date);
    expect(() => scalar.coerceInputLiteral?.(parseConstValue("true"))).toThrow(
      GraphQLError,
    );
  });
});

it("accepts integer literals only for timestamps", () => {
  const literal = parseConstValue(String(date.getTime()));
  expect(GraphQLTimestamp.coerceInputLiteral?.(literal)).toEqual(date);
  expect(() => GraphQLISODateTime.coerceInputLiteral?.(literal)).toThrow(
    GraphQLError,
  );
});
