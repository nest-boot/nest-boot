import {
  Field,
  ID,
  InputType,
  InterfaceType,
  ObjectType,
} from "@nest-boot/graphql";
import { GraphQLJSON, GraphQLJSONObject } from "graphql-type-json";
import type { JSONType } from "zod";

import { CustomFieldType } from "./custom-field-type.js";
import { CustomFieldDefinition } from "./entities/custom-field-definition.entity.js";

@ObjectType()
export class CustomField {
  @Field(() => ID) definitionId!: string;
  @Field(() => String) key!: string;
  @Field(() => CustomFieldType) type!: CustomFieldType;
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- The custom scalar serializes the validated JSON type.
  @Field(() => GraphQLJSON, { nullable: true }) value!: JSONType;
  @Field(() => CustomFieldDefinition) definition!: CustomFieldDefinition;
}

@InterfaceType()
export abstract class HasCustomFields {}

@InputType()
export class CustomFieldValueInput {
  @Field(() => ID, { nullable: true }) definitionId?: string | null;
  @Field(() => String, { nullable: true }) key?: string | null;
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- The custom scalar serializes the validated JSON type.
  @Field(() => GraphQLJSON, { nullable: true }) value!: JSONType;
}
@InputType({ isAbstract: true })
export abstract class SetCustomFieldsInputBase {
  abstract ownerType: string;
  @Field(() => ID) ownerId!: string;
  @Field(() => [CustomFieldValueInput]) fields!: CustomFieldValueInput[];
}
@ObjectType()
export class SetCustomFieldsPayload {
  @Field(() => [CustomField]) customFields!: CustomField[];
}
@InputType({ isAbstract: true })
export abstract class CreateCustomFieldDefinitionInputBase {
  abstract ownerType: string;
  @Field(() => String) key!: string;
  @Field(() => String) name!: string;
  @Field(() => String, { nullable: true }) description?: string | null;
  @Field(() => CustomFieldType) type!: CustomFieldType;
  @Field(() => GraphQLJSONObject, { nullable: true }) validations?: Record<
    string,
    unknown
  > | null;
  @Field(() => String, { nullable: true }) position?: string | null;
}
@InputType()
export class UpdateCustomFieldDefinitionInput {
  @Field(() => ID) id!: string;
  @Field(() => String, { nullable: true }) key?: string;
  @Field(() => String, { nullable: true }) name?: string;
  @Field(() => String, { nullable: true }) description?: string | null;
  @Field(() => GraphQLJSONObject, { nullable: true }) validations?: Record<
    string,
    unknown
  > | null;
  @Field(() => String, { nullable: true }) position?: string | null;
}
