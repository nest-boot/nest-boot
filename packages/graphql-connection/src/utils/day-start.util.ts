import { Temporal } from "@js-temporal/polyfill";
import { formatTimezoneOffset } from "@nest-boot/request-context";
import { GraphQLError } from "graphql";

/**
 * Returns the UTC instant corresponding to the start of the client's calendar day.
 * @param value - Value to inspect or transform.
 * @param timezone - Named timezone or fixed offset in minutes.
 * @param next - Use the following midnight for exclusive upper bounds.
 * @throws {GraphQLError} When the expanded boundary falls outside four-digit years.
 * @returns UTC instant corresponding to the requested midnight.
 */
export function dayStart(
  value: string,
  timezone: string | number,
  next = false,
): string {
  // Resolve each midnight independently because a local day may span 23 or 25 hours.
  const zone =
    typeof timezone === "number" ? formatTimezoneOffset(timezone) : timezone;
  const day = Temporal.PlainDate.from(value);
  const boundary = (next ? day.add({ days: 1 }) : day).toZonedDateTime(zone);
  const date = new Date(boundary.epochMilliseconds);
  const utcYear = date.getUTCFullYear();
  if (utcYear < 1 || utcYear > 9999) {
    throw new GraphQLError("Calendar boundary is outside years 0001–9999", {
      extensions: { code: "BAD_USER_INPUT" },
    });
  }
  return date.toISOString();
}
