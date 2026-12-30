import { Utils } from "@mikro-orm/core";

import type { FilterObject } from "../types/filter-object.type.js";
import { combine } from "./combine.util.js";
import { getFilterTimezone } from "./get-filter-timezone.util.js";
import { normalizeDateField } from "./normalize-date-field.util.js";

/**
 * Resolve local timestamps and expand calendar days into half-open ranges.
 * Run after schema validation and field replacements; explicit offsets stay exact.
 * @param value - Value to inspect or transform.
 * @param dateFields - Fields that accept date-aware filtering.
 * @param timezoneOffset - Named timezone or fixed offset in minutes.
 * @param path - Path to normalize or access.
 * @returns Filter with date-only comparisons expanded into timezone-aware ranges.
 */
export function normalizeDateFilter(
  value: unknown,
  dateFields: ReadonlyMap<string, "date" | "datetime">,
  timezoneOffset?: number | string,
  path = "",
): unknown {
  if (!Utils.isPlainObject<FilterObject>(value)) {
    return value;
  }
  const offset = () => (timezoneOffset ??= getFilterTimezone());
  const clauses = Reflect.ownKeys(value).map((field): FilterObject => {
    const condition = value[field];
    // MikroORM raw expressions use symbol keys. Their operands are opaque.
    if (typeof field === "symbol") {
      return { [field]: condition };
    }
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
    const type = dateFields.get(fieldPath);
    if (!type) {
      return {
        [field]: normalizeDateFilter(
          condition,
          dateFields,
          timezoneOffset,
          fieldPath,
        ),
      };
    }
    return normalizeDateField(field, type, condition, offset);
  });
  return combine(clauses);
}
