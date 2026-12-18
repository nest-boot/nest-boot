import { GraphQLError } from "graphql";

// graphql-js treats only a thrown error (or "undefined") as invalid input, so
// anything this scalar cannot represent must throw rather than return "null"
// or an "Invalid Date". The rejected value is not echoed back: graphql-js
// already prefixes a truncated form of it.
/**
 * @param value Value to process.
 * @returns Parsed date or an invalid input result.
 */
export function coerceDateTime(value: unknown): Date {
  // Numbers (epoch milliseconds) are accepted for backward compatibility.
  if (
    typeof value !== "string" &&
    typeof value !== "number" &&
    !(value instanceof Date)
  ) {
    throw new GraphQLError("DateTime cannot represent non-string value.");
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new GraphQLError(
      "DateTime cannot represent an invalid date-time value.",
    );
  }
  return date;
}
