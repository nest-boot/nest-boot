import { underscore } from "inflection";

import { customFieldOwnerTypeEnum } from "../enums/custom-field-owner-type.enum.js";
import { customFieldOwnerNameSchema } from "../schemas/custom-field-owner-name.schema.js";
import type { CustomFieldOwnerClass } from "../types/custom-field-owner-class.type.js";

/**
 * Maps one registered owner to its GraphQL enum member.
 * @param owner - Entity class that owns custom fields.
 * @returns The feature's contribution to CustomFieldOwnerType.
 */
export function customFieldOwnerEnum(owner: CustomFieldOwnerClass) {
  const name = underscore(
    customFieldOwnerNameSchema.parse(owner.name),
  ).toUpperCase();
  return {
    ...customFieldOwnerTypeEnum,
    values: {
      [name]: {
        value: owner.name,
        description: `Custom fields attached to \`${owner.name}\` resources.`,
      },
    },
  };
}
