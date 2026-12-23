import type { EntityProperty } from "@mikro-orm/core";
import { validate } from "uuid";

import { isUuidProperty } from "./is-uuid-property.util.js";

/**
 * Returns a canonical key only when JS can match the database's UUID equality.
 * @param value - A candidate scalar value.
 * @param property - Mapped property owning the value.
 * @returns Lowercase standard UUID or undefined for other values and mappings.
 */
export function normalizeUuid(
  value: unknown,
  property: Pick<EntityProperty, "columnTypes" | "customType"> | undefined,
): string | undefined {
  return isUuidProperty(property) && validate(value)
    ? (value as string).toLowerCase()
    : undefined;
}
