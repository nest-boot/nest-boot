import type { ConnectionFieldOptions } from "../types/connection-field-options.type.js";

/**
 * Resolve public sort keys to scalar properties, including the implicit ID order.
 * @param fields - Configured connection fields.
 * @returns Public field names and their sortable properties.
 * @throws {TypeError} If a relation path is marked sortable.
 * @internal
 */
export function getSortableFields<Entity extends object>(
  fields: Map<string, ConnectionFieldOptions<Entity>>,
) {
  const paths = new Map<string, string>();
  if (fields.get("id")?.sortable !== false) {
    paths.set("id", "id");
  }
  for (const { field, sortable, replacement } of fields.values()) {
    if (sortable && typeof replacement !== "function") {
      const key = replacement ?? field;
      if (key.includes(".")) {
        throw new TypeError(
          `Cannot sort by "${key}". Use a scalar field on the entity or remove sortable: true.`,
        );
      }
      paths.set(field, key);
    }
  }
  return paths;
}
