import { WorkspaceRole } from "@nest-boot/auth";
import { Field, InputType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";

import { CustomFieldType } from "../enums/custom-field-type.enum.js";
import { CustomFieldOwnerType } from "../utils/register-custom-field-owner-enum.util.js";

@InputType({
  description:
    "The target resource type, key, data type, validation rules, and role permissions for creating a new workspace custom field definition.",
})
export class CreateCustomFieldDefinitionInput {
  @Field(() => String, {
    description:
      "Machine-readable snake_case field key matching `^[a-z][a-z0-9_]{0,63}$`, unique per workspace and `ownerType`.",
  })
  key!: string;
  @Field(() => String, {
    description: "Human-readable display name for the custom field.",
  })
  name!: string;
  @Field(() => String, {
    nullable: true,
    description:
      "Optional help text explaining the custom field's purpose and expected input.",
  })
  description?: string | null;
  @Field(() => CustomFieldType, {
    description: "Immutable data type for values stored on this custom field.",
  })
  type!: CustomFieldType;
  @Field(() => GraphQLJSONObject, {
    nullable: true,
    description:
      "Optional JSON object of type-specific validation rules (such as `required`, `min`, `max`, `regex`, or `choices`).",
  })
  validations?: Record<string, unknown> | null;
  @Field(() => [WorkspaceRole], {
    nullable: true,
    description:
      "Workspace roles allowed to read this custom field, or null to allow all workspace roles.",
  })
  readRoles?: WorkspaceRole[] | null;
  @Field(() => [WorkspaceRole], {
    nullable: true,
    description:
      "Workspace roles allowed to write this custom field (must be a subset of `readRoles`), or null to allow all workspace roles.",
  })
  writeRoles?: WorkspaceRole[] | null;
  @Field(() => String, {
    nullable: true,
    description:
      "Optional lexicographical sort key controlling display order among custom fields of the same `ownerType`.",
  })
  position?: string | null;
  @Field(() => CustomFieldOwnerType, {
    description:
      "The domain resource type that will own values for this custom field definition. Cannot be changed after creation.",
  })
  ownerType!: string;
}
