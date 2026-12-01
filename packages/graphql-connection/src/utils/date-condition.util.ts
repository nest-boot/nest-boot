import type { FilterObject } from "../types/filter-object.type.js";
import { dayStart } from "./day-start.util.js";
import { isDateOnly } from "./is-date-only.util.js";
import { nextDayStart } from "./next-day-start.util.js";

/**
 * Returns date-aware comparison for the selected field.
 * @param field - Field name to inspect.
 * @param operator - Comparison operator to apply.
 * @param value - Value to inspect or transform.
 * @param timezoneOffset - Client timezone offset in minutes.
 * @returns Date-aware comparison for the selected field.
 */
export function dateCondition(
  field: string,
  operator: string,
  value: unknown,
  timezoneOffset: number,
): FilterObject {
  if (
    (operator === "$in" || operator === "$nin") &&
    Array.isArray(value) &&
    value.some(isDateOnly)
  ) {
    const alternatives = value.map((item) =>
      dateCondition(field, "$eq", item, timezoneOffset),
    );
    const included = { $or: alternatives };
    return operator === "$nin" ? { $not: included } : included;
  }
  if (!isDateOnly(value)) {
    return { [field]: { [operator]: value } };
  }

  const start = dayStart(value, timezoneOffset).toISOString();
  switch (operator) {
    case "$eq":
      return {
        [field]: { $gte: start, $lt: nextDayStart(value, timezoneOffset) },
      };
    case "$ne":
      return {
        $not: {
          [field]: { $gte: start, $lt: nextDayStart(value, timezoneOffset) },
        },
      };
    case "$gte":
    case "$lt":
      return { [field]: { [operator]: start } };
    case "$gt":
      return { [field]: { $gte: nextDayStart(value, timezoneOffset) } };
    case "$lte":
      return { [field]: { $lt: nextDayStart(value, timezoneOffset) } };
    default:
      return { [field]: { [operator]: value } };
  }
}
