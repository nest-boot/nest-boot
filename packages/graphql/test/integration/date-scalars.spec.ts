import { GraphQLISODateTime, GraphQLTimestamp } from "@nest-boot/graphql";
import { GraphQLError, parseValue } from "graphql";

const iso = "2025-05-02T10:30:00.000Z";
const date = new Date(iso);

describe.each([GraphQLISODateTime, GraphQLTimestamp])("$name", (scalar) => {
  it("round-trips variables and schema defaults", () => {
    for (const value of [iso, date, date.getTime()]) {
      expect(scalar.parseValue(value)).toEqual(date);
      expect(scalar.serialize(value)).toBe(
        scalar === GraphQLTimestamp ? date.getTime() : iso,
      );
    }
  });

  it("rejects invalid values during parsing and serialization", () => {
    for (const value of ["invalid", {}, [iso], new Date(Number.NaN)]) {
      expect(() => scalar.parseValue(value)).toThrow(GraphQLError);
      expect(() => scalar.serialize(value)).toThrow(GraphQLError);
    }
  });

  it("accepts string literals and rejects invalid literal kinds", () => {
    expect(scalar.parseLiteral(parseValue(JSON.stringify(iso)), {})).toEqual(
      date,
    );
    expect(() => scalar.parseLiteral(parseValue("true"), {})).toThrow(
      GraphQLError,
    );
  });
});

it("accepts integer literals only for timestamps", () => {
  const literal = parseValue(String(date.getTime()));
  expect(GraphQLTimestamp.parseLiteral(literal, {})).toEqual(date);
  expect(() => GraphQLISODateTime.parseLiteral(literal, {})).toThrow(
    GraphQLError,
  );
});
