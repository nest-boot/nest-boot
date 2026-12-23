import { sql } from "@mikro-orm/core";
import { GraphQLError } from "graphql";
import { parseRelativeDate } from "mikro-orm-filter-query-schema";

// Conservative whole-year bounds stay within PostgreSQL timestamp limits
// without consulting the application clock. Only the database resolves now().
const units = {
  s: ["seconds", 31_536_000],
  m: ["minutes", 525_600],
  h: ["hours", 8_760],
  d: ["days", 365],
  w: ["weeks", 52],
  M: ["months", 12],
  y: ["years", 1],
} as const;

/**
 * Shift the transaction timestamp on the caller's local calendar. Both time
 * zone conversions use a fixed interval, independent of the database session.
 * @param value - A validated temporal operand.
 * @param type - Calendar date or timestamp.
 * @param offset - UTC minus local time in minutes, read only for relative values.
 * @throws {GraphQLError} When an offset exceeds the supported PostgreSQL range.
 * @returns A parameterized PostgreSQL expression or undefined for an absolute value.
 */
export function relativeDate(
  value: string,
  type: "date" | "datetime",
  offset: () => number,
) {
  const relative = parseRelativeDate(value, type);
  if (!relative) {
    return;
  }
  const [name, perYear] = units[relative.unit];
  const years = relative.amount / perYear;
  if (years < -6000 || years > 290000) {
    throw new GraphQLError("Relative date is outside the supported range", {
      extensions: { code: "BAD_USER_INPUT" },
    });
  }
  const zone = `${-offset()} minutes`;
  const interval = `${relative.amount} ${name}`;
  return type === "date"
    ? sql`((now() at time zone ${zone}::interval) + ${interval}::interval)::date`
    : sql`((now() at time zone ${zone}::interval) + ${interval}::interval) at time zone ${zone}::interval`;
}
