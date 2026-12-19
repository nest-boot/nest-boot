import type { ConnectionFieldOptions } from "../types/connection-field-options.type.js";

/**
 * Resolve public sort keys to entity paths, including the implicit ID order.
 * @param fields - Configured connection fields.
 * @returns Public field names and their sortable paths.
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
      paths.set(field, replacement ?? field);
    }
  }
  return paths;
}
