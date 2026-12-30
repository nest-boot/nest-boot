import { Temporal } from "@js-temporal/polyfill";
import { Utils } from "@mikro-orm/core";
import { formatTimezoneOffset } from "@nest-boot/request-context";
import { GraphQLError } from "graphql";

import type { FilterObject } from "../types/filter-object.type.js";
import { combine } from "./combine.util.js";
import { dateCondition } from "./date-condition.util.js";
import { isDateOnly } from "./is-date-only.util.js";
import { isPostgresDateInRange } from "./is-postgres-date-in-range.util.js";
import { relativeDate } from "./relative-date.util.js";

/**
 * Resolve one scalar date field, before calling a custom replacement if present.
 * @param field - Field name.
 * @param type - Calendar date or timestamp.
 * @param condition - Validated scalar, list or operator map.
 * @param offset - Lazy timezone name or fixed offset.
 * @param replace - Optional comparison callback.
 * @returns A predicate with concrete timestamp boundaries and SQL intervals.
 * @throws {GraphQLError} When the calendar year or UTC displacement cannot be represented.
 */
export function normalizeDateField(
  field: string,
  type: "date" | "datetime",
  condition: unknown,
  offset: () => string | number,
  replace?: (operator: string, value: unknown) => FilterObject,
): FilterObject {
  const resolve = (operand: unknown) => {
    if (typeof operand !== "string") {
      return operand;
    }
    if (!isPostgresDateInRange(operand)) {
      throw new GraphQLError(
        "Date or timezone offset is outside the supported range",
        {
          extensions: { code: "BAD_USER_INPUT" },
        },
      );
    }
    if (type === "datetime" && /^\d{4}-\d{2}-\d{2}T[\d:.]+$/.test(operand)) {
      const timezone = offset();
      const zone =
        typeof timezone === "number"
          ? formatTimezoneOffset(timezone)
          : timezone;
      // Intl also accepts offsets outside PostgreSQL's timestamp displacement range.
      if (typeof timezone === "number" && isPostgresDateInRange(zone)) {
        return operand + zone;
      }
      return Temporal.PlainDateTime.from(operand)
        .toZonedDateTime(zone)
        .toInstant()
        .toString();
    }
    return relativeDate(operand, type, offset) ?? operand;
  };

  if (type === "datetime" && isDateOnly(condition)) {
    return dateCondition(field, "$eq", resolve(condition), offset);
  }
  if (Array.isArray(condition)) {
    const values = condition.map(resolve);
    return type === "date"
      ? { [field]: { $in: values } }
      : dateCondition(field, "$in", values, offset);
  }
  if (!Utils.isPlainObject<FilterObject>(condition)) {
    return { [field]: resolve(condition) };
  }

  const operators = { ...condition };
  let expand = false;
  for (const [operator, value] of Object.entries(condition)) {
    const resolved = Array.isArray(value) ? value.map(resolve) : resolve(value);
    operators[operator] = resolved;
    expand ||= Array.isArray(resolved)
      ? resolved.some(isDateOnly)
      : isDateOnly(resolved);
  }
  if (!replace && (type === "date" || !expand)) {
    return { [field]: operators };
  }
  return combine(
    Reflect.ownKeys(operators).map((operator) => {
      const value = operators[operator];
      if (typeof operator === "symbol") {
        return { [field]: { [operator]: value } };
      }
      if (type === "date" && replace) {
        return replace(operator, value);
      }
      return dateCondition(field, operator, value, offset, replace);
    }),
  );
}
