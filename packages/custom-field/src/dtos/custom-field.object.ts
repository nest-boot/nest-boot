import { Field, ID, ObjectType } from "@nest-boot/graphql";
import { GraphQLJSON } from "graphql-type-json";

import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import { CustomFieldType } from "../enums/custom-field-type.enum.js";
import type { JsonValue } from "../types/json-value.type.js";

@ObjectType({
  description:
    "A resolved custom field value on a domain resource paired with its workspace definition.",
})
export class CustomField {
  @Field(() => ID, {
    description: "UUID of the `CustomFieldDefinition` governing this field.",
  })
  definitionId!: string;
  @Field(() => String, {
    description: "Machine-readable key of the custom field definition.",
  })
  key!: string;
  @Field(() => CustomFieldType, {
    description: "Data type of the custom field definition.",
  })
  type!: CustomFieldType;
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- The custom scalar serializes the validated JSON type.
  @Field(() => GraphQLJSON, {
    nullable: true,
    description:
      "Decoded JSON representation of the stored custom field value, or null when no value is set on the resource.",
  })
  jsonValue!: JsonValue;
  @Field(() => CustomFieldDefinition, {
    description: "The custom field definition metadata for this field.",
  })
  definition!: CustomFieldDefinition;
}
