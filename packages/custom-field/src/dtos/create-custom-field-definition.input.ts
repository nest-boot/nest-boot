import { Field, InputType } from "@nest-boot/graphql";

import { CustomFieldOwnerType } from "../scalars/custom-field-owner-type.scalar.js";
import { CustomFieldDefinitionInput } from "./custom-field-definition.input.js";

@InputType({
  description:
    "The target resource type, key, data type, validation rules, and role permissions for creating a new workspace custom field definition.",
})
export class CreateCustomFieldDefinitionInput extends CustomFieldDefinitionInput {
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- The schema transform exposes owner names as an application-specific enum.
  @Field(() => CustomFieldOwnerType, {
    description:
      "The domain resource type that will own values for this custom field definition. Cannot be changed after creation.",
  })
  ownerType!: CustomFieldOwnerType;
}
