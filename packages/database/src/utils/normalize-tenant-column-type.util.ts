import { t } from "@mikro-orm/core";

import type { TenantColumnType } from "../types/tenant-column-type.type.js";

/**
 * Normalizes a MikroORM property type into a supported SQL tenant cast type.
 * @param rawType - Raw MikroORM property type token or string.
 * @returns Normalized SQL cast type, or `undefined` if unsupported.
 */
export function normalizeTenantColumnType(
  rawType: unknown,
): TenantColumnType | undefined {
  if (rawType === t.uuid || rawType === "uuid") {
    return "uuid";
  }
  if (
    rawType === t.integer ||
    rawType === "integer" ||
    rawType === "int" ||
    rawType === "number"
  ) {
    return "integer";
  }
  if (rawType === t.bigint || rawType === "bigint") {
    return "bigint";
  }
  if (
    rawType === t.text ||
    rawType === t.string ||
    rawType === "text" ||
    rawType === "string"
  ) {
    return "text";
  }
  return undefined;
}
