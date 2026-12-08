import { WorkspaceRole } from "@nest-boot/auth";
import { Field, ID, InputType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";

@InputType({
  description:
    "The changes to apply to an existing custom field definition. Omit a field to keep its current value; the definition's `ownerType` and `type` cannot be changed.",
})
export class UpdateCustomFieldDefinitionInput {
  @Field(() => ID, {
    description: "UUID of the custom field definition to update.",
  })
  id!: string;
  @Field(() => String, {
    nullable: true,
    description:
      "Replacement snake_case field key matching `^[a-z][a-z0-9_]{0,63}$`.",
  })
  key?: string;
  @Field(() => String, {
    nullable: true,
    description: "Replacement human-readable display name.",
  })
  name?: string;
  @Field(() => String, {
    nullable: true,
    description:
      "Replacement help text for the custom field, or null to clear it.",
  })
  description?: string | null;
  @Field(() => GraphQLJSONObject, {
    nullable: true,
    description:
      "Replacement JSON validation constraints object, or null to reset validation rules.",
  })
  validations?: Record<string, unknown> | null;
  @Field(() => [WorkspaceRole], {
    nullable: true,
    description:
      "Replacement workspace roles permitted to read this custom field, or null to allow all workspace roles.",
  })
  readRoles?: WorkspaceRole[] | null;
  @Field(() => [WorkspaceRole], {
    nullable: true,
    description:
      "Replacement workspace roles permitted to write this custom field (must be a subset of `readRoles`), or null to allow all workspace roles.",
  })
  writeRoles?: WorkspaceRole[] | null;
  @Field(() => String, {
    nullable: true,
    description:
      "Replacement lexicographical sort key for ordering this definition, or null to clear.",
  })
  position?: string | null;
}
