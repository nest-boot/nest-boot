import { registerEnumType } from "@nest-boot/graphql";
import { underscore } from "inflection";

import { CustomFieldOwnerType } from "../enums/custom-field-owner-type.enum.js";
import { customFieldOwnerNameSchema } from "../schemas/custom-field-owner-name.schema.js";

/**
 * Registers the owners of the process's Nest application before schema generation.
 * @param names - Class names collected from active feature modules.
 * @throws {Error} When owners are missing, enum members collide, or the registered set changes.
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
  const keys = Object.keys(values);
  if (keys.length === 0) {
    throw new Error(
      "Register at least one custom field owner with CustomFieldModule.forFeature([Owner]).",
    );
  }

  const registeredCount = Object.keys(CustomFieldOwnerType).length;
  if (registeredCount > 0) {
    if (
      registeredCount !== keys.length ||
      keys.some((key) => CustomFieldOwnerType[key] !== values[key])
    ) {
      throw new Error(
        "CustomFieldOwnerType already has a different owner set. Start a new process to change the registered owners.",
      );
    }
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
