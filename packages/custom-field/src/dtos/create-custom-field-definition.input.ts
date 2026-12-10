import { Field, InputType } from "@nest-boot/graphql";

import { CustomFieldOwnerType } from "../enums/custom-field-owner-type.enum.js";
import { CustomFieldDefinitionInput } from "./custom-field-definition.input.js";

@InputType({
  description:
    "The target resource type, key, data type, validation rules, and role permissions for creating a new workspace custom field definition.",
})
export class CreateCustomFieldDefinitionInput extends CustomFieldDefinitionInput {
  @Field(() => CustomFieldOwnerType, {
    description:
      "The domain resource type that will own values for this custom field definition. Cannot be changed after creation.",
  })
  ownerType!: string;
}
