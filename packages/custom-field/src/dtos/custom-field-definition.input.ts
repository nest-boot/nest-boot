import { WorkspaceRole } from "@nest-boot/auth";
import { Field, InputType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";

import { CustomFieldType } from "../enums/custom-field-type.enum.js";

@InputType({ isAbstract: true })
export abstract class CustomFieldDefinitionInput {
  abstract ownerType: string;
  @Field(() => String) key!: string;
  @Field(() => String) name!: string;
  @Field(() => String, { nullable: true }) description?: string | null;
  @Field(() => CustomFieldType) type!: CustomFieldType;
  @Field(() => GraphQLJSONObject, { nullable: true }) validations?: Record<
    string,
    unknown
  > | null;
  @Field(() => [WorkspaceRole], { nullable: true }) readRoles?:
    | WorkspaceRole[]
    | null;
  @Field(() => [WorkspaceRole], { nullable: true }) writeRoles?:
    | WorkspaceRole[]
    | null;
  @Field(() => String, { nullable: true }) position?: string | null;
}
