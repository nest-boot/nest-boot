import type { FilterObject } from "../types/filter-object.type.js";
import { combine } from "./combine.util.js";
import { dateCondition } from "./date-condition.util.js";
import { isDateOnly } from "./is-date-only.util.js";
import { isObject } from "./is-object.util.js";

/**
 * Expand validated date-only filters into half-open day ranges.
 * Run after schema validation and field replacements; timestamps stay exact.
 * @param value - Value to inspect or transform.
 * @param dateFields - Fields that accept date-aware filtering.
 * @param timezoneOffset - Client timezone offset in minutes.
 * @param path - Path to normalize or access.
 * @returns Filter with date-only comparisons expanded into timezone-aware ranges.
 */
export function normalizeDateFilter(
  value: unknown,
  dateFields: ReadonlySet<string>,
  timezoneOffset: number,
  path = "",
): unknown {
  if (!isObject(value)) {
    return value;
  }
  const clauses = Object.entries(value).map(
    ([field, condition]): FilterObject => {
      if ((field === "$and" || field === "$or") && Array.isArray(condition)) {
        return {
          [field]: condition.map((item) =>
            normalizeDateFilter(item, dateFields, timezoneOffset, path),
          ),
        };
      }
      if (field === "$not") {
        return {
          [field]: normalizeDateFilter(
            condition,
            dateFields,
            timezoneOffset,
            path,
          ),
        };
      }
      const fieldPath = path ? `${path}.${field}` : field;
      if (!dateFields.has(fieldPath)) {
        return {
          [field]: normalizeDateFilter(
            condition,
            dateFields,
            timezoneOffset,
            fieldPath,
          ),
        };
      }
      if (isDateOnly(condition)) {
        return dateCondition(field, "$eq", condition, timezoneOffset);
      }
      if (Array.isArray(condition)) {
        return dateCondition(field, "$in", condition, timezoneOffset);
      }
      if (!isObject(condition)) {
        return { [field]: condition };
      }
      if (
        !Object.values(condition).some(
          (operand) =>
            isDateOnly(operand) ||
            (Array.isArray(operand) && operand.some(isDateOnly)),
        )
      ) {
        return { [field]: condition };
      }
      // The schema has already expanded $between to $gte / $lte.
      return combine(
        Object.entries(condition).map(([operator, operand]) =>
          dateCondition(field, operator, operand, timezoneOffset),
        ),
      );
    },
  );
  return combine(clauses);
}
