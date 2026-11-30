import type { JsonValue } from "../types/json-value.type.js";
import { isPostgresString } from "./is-postgres-string.util.js";

const maxDepth = 32;

/**
 * @param value - JSON decoded from the submitted string.
 * @returns The first validation issue, including its location in the field value.
 */
export function prepareJsonValue(value: JsonValue) {
  const path: (string | number)[] = [];

  /**
   * @param item - Value at the current path.
   * @returns The first error, leaving the path at the rejected value.
   */
  function visit(item: JsonValue): string | undefined {
    if (typeof item === "string" && !isPostgresString(item)) {
      return "Invalid PostgreSQL JSON string";
    }
    if (typeof item === "number" && !Number.isFinite(item)) {
      return "Invalid JSON number";
    }
    if (item === null || typeof item !== "object") {
      return;
    }
    // A container at the root is level 1. Scalar leaves add no level.
    if (path.length >= maxDepth) {
      return `JSON nesting exceeds ${String(maxDepth)} levels`;
    }
    const entries = Array.isArray(item) ? item.entries() : Object.entries(item);
    for (const [key, child] of entries) {
      path.push(key);
      if (typeof key === "string" && !isPostgresString(key)) {
        return "Invalid PostgreSQL JSON key";
      }
      const message = visit(child);
      if (message) {
        return message;
      }
      path.pop();
    }
    if (!Array.isArray(item)) {
      // Preserve the record decoder's omission of this reserved key.
      Reflect.deleteProperty(item, "__proto__");
    }
  }

  const message = visit(value);
  return message ? { message, path } : undefined;
}
