import { GraphQLError } from "graphql";

/**
 * Returns the UTC instant corresponding to the start of the client's calendar day.
 * @param value - Value to inspect or transform.
 * @param timezoneOffset - Client timezone offset in minutes.
 * @param next - Use the following midnight for exclusive upper bounds.
 * @throws {GraphQLError} When the expanded boundary falls outside four-digit years.
 * @returns UTC instant corresponding to the requested midnight.
 */
export function dayStart(
  value: string,
  timezoneOffset: number,
  next = false,
): string {
  // ISO date-only inputs are validated by the schema and parse at UTC midnight.
  const date = new Date(value);
  date.setUTCMinutes(timezoneOffset + (next ? 1440 : 0));
  const utcYear = date.getUTCFullYear();
  if (utcYear < 1 || utcYear > 9999) {
    throw new GraphQLError("Calendar boundary is outside years 0001–9999", {
      extensions: { code: "BAD_USER_INPUT" },
    });
  }
  return date.toISOString();
}
