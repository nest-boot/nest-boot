import { registerEnumType } from "@nest-boot/graphql";
import { underscore } from "inflection";

import { customFieldOwnerNameSchema } from "../schemas/custom-field-owner-name.schema.js";

/** Shared enum reference used by the code-first decorators in this process. */
export const CustomFieldOwnerType: Record<string, string> = {};

/**
 * Registers the owners of the process's Nest application before schema generation.
 * @param names - Class names collected from active feature modules.
 * @throws {Error} When owner names normalize to the same GraphQL enum member.
 */
export function registerCustomFieldOwnerEnum(names: Iterable<string>): void {
  const values: Record<string, string> = {};
  const valuesMap: Record<string, { description: string }> = {};
  for (const name of names) {
    const key = underscore(
      customFieldOwnerNameSchema.parse(name),
    ).toUpperCase();
    if (Object.hasOwn(values, key)) {
      throw new Error(`Duplicate CustomFieldOwnerType enum value: ${key}`);
    }
    values[key] = name;
    valuesMap[key] = {
      description: `Custom fields attached to \`${name}\` resources.`,
    };
  }
  if (
    Object.keys(values).length === 0 ||
    Object.keys(CustomFieldOwnerType).length > 0
  ) {
    return;
  }

  Object.assign(CustomFieldOwnerType, values);
  registerEnumType(CustomFieldOwnerType, {
    name: "CustomFieldOwnerType",
    description:
      "Domain resource types in this application that support workspace custom field definitions.",
    valuesMap,
  });
}
