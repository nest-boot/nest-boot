import { registerEnumType } from "@nest-boot/graphql";
import { underscore } from "inflection";

import { CustomFieldOwnerType } from "../enums/custom-field-owner-type.enum.js";
import { customFieldOwnerNameSchema } from "../schemas/custom-field-owner-name.schema.js";

let registered = false;

/**
 * Registers the owners of the process's Nest application before schema generation.
 * @param names - Class names collected from active feature modules.
 * @throws {Error} When owner names normalize to the same GraphQL enum member.
 */
export function registerCustomFieldOwnerEnum(names: Iterable<string>): void {
  const values = new Map<string, string>();
  for (const name of names) {
    const key = underscore(
      customFieldOwnerNameSchema.parse(name),
    ).toUpperCase();
    if (values.has(key)) {
      throw new Error(`Duplicate CustomFieldOwnerType enum value: ${key}`);
    }
    values.set(key, name);
  }

  if (registered || values.size === 0) {
    return;
  }

  const valuesMap: Record<string, { description: string }> = {};
  for (const [key, name] of values) {
    CustomFieldOwnerType[key] = name;
    valuesMap[key] = {
      description: `Custom fields attached to \`${name}\` resources.`,
    };
  }
  registerEnumType(CustomFieldOwnerType, {
    name: "CustomFieldOwnerType",
    description:
      "Domain resource types in this application that support workspace custom field definitions.",
    valuesMap,
  });
  registered = true;
}
