import { GraphQLError } from "graphql";

import { calendarDateSchema } from "../schemas/calendar-date.schema.js";

export const dateErrorMessage = "Date must be a valid YYYY-MM-DD string.";

/**
 * Validates a value at the GraphQL boundary and preserves its calendar day.
 * @param value - The value being coerced.
 * @returns The validated calendar date string.
 * @throws {GraphQLError} If the value is not a calendar date string.
 */
export function coerceDate(value: unknown): string {
  const result = calendarDateSchema.safeParse(value);
  if (!result.success) {
    throw new GraphQLError(dateErrorMessage);
  }
  return result.data;
}
