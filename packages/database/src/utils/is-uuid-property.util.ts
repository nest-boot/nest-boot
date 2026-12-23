import { type EntityProperty, UuidType } from "@mikro-orm/core";

/**
 * @param property - A discovered MikroORM property.
 * @returns Whether the column uses native UUID equality without a custom conversion.
 * @internal
 */
export function isUuidProperty(
  property: Pick<EntityProperty, "columnTypes" | "customType"> | undefined,
): boolean {
  return (
    property?.columnTypes?.[0] === "uuid" &&
    (!property.customType || property.customType.constructor === UuidType)
  );
}
