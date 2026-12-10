import { transformSchema } from "@nest-boot/graphql";
import {
  GraphQLEnumType,
  type GraphQLEnumValueConfigMap,
  type GraphQLSchema,
} from "graphql";
import { underscore } from "inflection";

import { CustomFieldOwnerType } from "../scalars/custom-field-owner-type.scalar.js";
import { customFieldOwnerNameSchema } from "../schemas/custom-field-owner-name.schema.js";
import type { CustomFieldOwnerClass } from "../types/custom-field-owner-class.type.js";

/**
 * Builds the enum used by the input, argument and output fields of one application.
 * @param owners - Owners discovered in the current Nest container.
 * @returns A schema transformation that leaves unrelated schemas unchanged.
 * @throws {Error} When two owner names map to the same enum value.
 */
export function createCustomFieldOwnerEnumTransform(
  owners: ReadonlyMap<string, CustomFieldOwnerClass>,
): (schema: GraphQLSchema) => GraphQLSchema {
  const values: GraphQLEnumValueConfigMap = {};
  for (const name of owners.keys()) {
    const key = underscore(
      customFieldOwnerNameSchema.parse(name),
    ).toUpperCase();
    if (Object.hasOwn(values, key)) {
      throw new Error(`Duplicate CustomFieldOwnerType enum value: ${key}`);
    }
    values[key] = {
      value: name,
      description: `Custom fields attached to \`${name}\` resources.`,
    };
  }
  const enumType = new GraphQLEnumType({
    name: CustomFieldOwnerType.name,
    description: CustomFieldOwnerType.description,
    values,
  });
  return (schema) =>
    schema.getType(CustomFieldOwnerType.name) === CustomFieldOwnerType
      ? transformSchema(schema, (type) =>
          type === CustomFieldOwnerType ? enumType : undefined,
        )
      : schema;
}
