import { postgresStringSchema } from "../schemas/postgres-string.schema.js";
import type { JsonValue } from "../types/json-value.type.js";

/**
 * @param value - A JSON value destined for PostgreSQL.
 * @returns The path to the first unsupported key or string, including an empty path for the root.
 */
export function findInvalidJsonString(
  value: JsonValue,
): (string | number)[] | undefined {
  if (typeof value === "string") {
    return postgresStringSchema.safeParse(value).success ? undefined : [];
  }
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      const path = findInvalidJsonString(item);
      if (path) {
        return [index, ...path];
      }
    }
  } else {
    for (const [key, item] of Object.entries(value)) {
      if (!postgresStringSchema.safeParse(key).success) {
        return [key];
      }
      const path = findInvalidJsonString(item);
      if (path) {
        return [key, ...path];
      }
    }
  }
}
