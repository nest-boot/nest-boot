import type { FilterObject } from "../types/filter-object.type.js";

/**
 * Returns whether the value is a non-null object suitable for a filter.
 * @param value - Value to inspect or transform.
 * @returns Whether the value is a non-null object suitable for a filter.
 */
export function isObject(value: unknown): value is FilterObject {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}
