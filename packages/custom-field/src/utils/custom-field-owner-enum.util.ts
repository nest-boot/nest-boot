import type { GraphQLEnumValueConfigMap } from "graphql";
import { underscore } from "inflection";

import { customFieldOwnerTypeEnum } from "../enums/custom-field-owner-type.enum.js";
import { customFieldOwnerNameSchema } from "../schemas/custom-field-owner-name.schema.js";
import type { CustomFieldOwnerClass } from "../types/custom-field-owner-class.type.js";

/**
 * Maps each registered owner to its GraphQL name.
 * @param entities - Registered resource classes by name.
 * @returns The owner type for this application's schema.
 * @throws {Error} When normalized names collide.
 */
export function customFieldOwnerEnum(
  entities: ReadonlyMap<string, CustomFieldOwnerClass>,
) {
  const values: GraphQLEnumValueConfigMap = {};
  for (const owner of entities.keys()) {
    const name = underscore(
      customFieldOwnerNameSchema.parse(owner),
    ).toUpperCase();
    if (Object.hasOwn(values, name)) {
      throw new Error(`Duplicate CustomFieldOwnerType enum value: ${name}`);
    }
    values[name] = {
      value: owner,
      description: `Custom fields attached to \`${owner}\` resources.`,
    };
  }
  return { ...customFieldOwnerTypeEnum, values };
}
