import { Field, ID, ObjectType } from "@nest-boot/graphql";
import { GraphQLJSON } from "graphql-type-json";

import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import { CustomFieldType } from "../enums/custom-field-type.enum.js";
import type { JsonValue } from "../types/json-value.type.js";

@ObjectType()
export class CustomField {
  @Field(() => ID) definitionId!: string;
  @Field(() => String) key!: string;
  @Field(() => CustomFieldType) type!: CustomFieldType;
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- The custom scalar serializes the validated JSON type.
  @Field(() => GraphQLJSON, { nullable: true }) jsonValue!: JsonValue;
  @Field(() => CustomFieldDefinition) definition!: CustomFieldDefinition;
}
