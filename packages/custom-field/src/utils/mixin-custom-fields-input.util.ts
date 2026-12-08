import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";
import type { Type } from "@nestjs/common";

import { CustomFieldValueInput } from "../dtos/custom-field-value.input.js";
import type { CustomFieldsInput } from "../interfaces/custom-fields-input.interface.js";
import { changesSchema } from "../schemas/custom-field-changes.schema.js";

/**
 * Adds the optional custom field patch list to a GraphQL and Zod input.
 * @param base - Optional input whose fields and validations are inherited.
 * @returns An abstract GraphQL input for use by a resource's create or update DTO.
 */
export function mixinCustomFieldsInput<T extends object = object>(
  base?: Type<T>,
): Type<T & CustomFieldsInput> {
  const Parent: Type<object> = base ?? class {};
  @InputType({ isAbstract: true })
  class CustomFieldsInputMixin extends Parent implements CustomFieldsInput {
    @Field(() => [CustomFieldValueInput], {
      nullable: true,
      description:
        "Custom field values to set or clear on the resource. Omitted custom fields remain unchanged on updates.",
    })
    @ZodField(changesSchema.nullish())
    customFields?: CustomFieldValueInput[] | null;
  }
  return CustomFieldsInputMixin as Type<T & CustomFieldsInput>;
}
