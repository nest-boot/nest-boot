import { Args, Parent, ResolveField, Resolver } from "@nest-boot/graphql";

import { CustomField } from "../dtos/custom-field.object.js";
import type { CustomFieldOwner } from "../interfaces/custom-field-owner.interface.js";
import { HasCustomFields } from "../interfaces/has-custom-fields.interface.js";
import { CustomFieldService } from "../services/custom-field.service.js";

@Resolver(() => HasCustomFields)
export class CustomFieldOwnerResolver {
  constructor(private readonly customFieldService: CustomFieldService) {}

  @ResolveField(() => CustomField, {
    nullable: true,
    description:
      "Reads a single custom field on this resource by its definition `key`. Returns null if the definition does not exist or the caller lacks read access.",
  })
  async customField(
    @Parent() owner: CustomFieldOwner,
    @Args("key", {
      type: () => String,
      description:
        "The snake_case `key` of the custom field definition to read.",
    })
    key: string,
  ) {
    const [field] = await this.customFieldService.read(owner, [key]);
    return field;
  }

  @ResolveField(() => [CustomField], {
    nullable: "items",
    description:
      "Reads multiple custom fields on this resource in the same order as `keys`, returning null entries for unknown or unreadable keys.",
    complexity: {
      estimate: ({ args, childComplexity }) =>
        Math.max(1, (args.keys as string[]).length * (1 + childComplexity)),
      actual: ({ args, childComplexity }) =>
        Math.max(1, (args.keys as string[]).length) + childComplexity,
    },
  })
  customFields(
    @Parent() owner: CustomFieldOwner,
    @Args("keys", {
      type: () => [String],
      description:
        "Ordered list of custom field definition `key` values to resolve.",
    })
    keys: string[],
  ) {
    return this.customFieldService.read(owner, keys);
  }
}
