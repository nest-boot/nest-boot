import type { FilterObject } from "../types/filter-object.type.js";
import { combine } from "./combine.util.js";
import { dayStart } from "./day-start.util.js";
import { isDateOnly } from "./is-date-only.util.js";

/**
 * Expand timestamp days before emitting comparisons, including custom predicates.
 * @param field - Entity path or public callback field.
 * @param operator - Validated comparison.
 * @param value - Resolved operand, which may still contain calendar days.
 * @param offset - Read the caller's offset only when expanding a day.
 * @param replace - Map one concrete comparison to a custom predicate.
 * @returns A timestamp condition covering the requested instants.
 */
export function dateCondition(
  field: string,
  operator: string,
  value: unknown,
  offset: () => string | number,
  replace?: (operator: string, value: unknown) => FilterObject,
): FilterObject {
  if (
    (operator === "$in" || operator === "$nin") &&
    Array.isArray(value) &&
    value.some(isDateOnly)
  ) {
    const alternatives = value.map((item) =>
      dateCondition(field, "$eq", item, offset, replace),
    );
    const included = { $or: alternatives };
    return operator === "$nin" ? { $not: included } : included;
  }
  const compare =
    replace ?? ((op, operand) => ({ [field]: { [op]: operand } }));
  if (!isDateOnly(value)) {
    return compare(operator, value);
  }

  const timezone = offset();
  switch (operator) {
    case "$eq":
    case "$ne": {
      const start = dayStart(value, timezone);
      const end = dayStart(value, timezone, true);
      const range = replace
        ? combine([replace("$gte", start), replace("$lt", end)])
        : { [field]: { $gte: start, $lt: end } };
      return operator === "$ne" ? { $not: range } : range;
    }
    case "$gte":
    case "$lt":
      return compare(operator, dayStart(value, timezone));
    case "$gt":
      return compare("$gte", dayStart(value, timezone, true));
    case "$lte":
      return compare("$lt", dayStart(value, timezone, true));
    default:
      return compare(operator, value);
  }
}
