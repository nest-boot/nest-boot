import { GraphQLError } from "graphql";

// See "coerceDateTime": invalid input must throw, never become "null" or an
// "Invalid Date", and the rejected value is not echoed back.
/**
 * @param value Value to process.
 * @returns Date represented by the timestamp.
 */
export function coerceTimestamp(value: unknown): Date {
  if (
    typeof value !== "number" &&
    typeof value !== "string" &&
    !(value instanceof Date)
  ) {
    throw new GraphQLError("Timestamp cannot represent non-numeric value.");
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new GraphQLError("Timestamp cannot represent an invalid date value.");
  }
  return date;
}
