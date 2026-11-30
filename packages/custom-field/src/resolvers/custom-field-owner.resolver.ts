import { Args, Parent, ResolveField, Resolver } from "@nest-boot/graphql";

import { CustomField } from "../dtos/custom-field.object.js";
import type { CustomFieldOwner } from "../interfaces/custom-field-owner.interface.js";
import { HasCustomFields } from "../interfaces/has-custom-fields.interface.js";
import { CustomFieldService } from "../services/custom-field.service.js";

@Resolver(() => HasCustomFields)
export class CustomFieldOwnerResolver {
  constructor(readonly customFieldService: CustomFieldService) {}
  @ResolveField(() => CustomField, { nullable: true })
  async customField(
    @Parent() owner: CustomFieldOwner,
    @Args("key", { type: () => String }) key: string,
  ) {
    const [field] = await this.customFieldService.read(owner, [key]);
    return field;
  }
  @ResolveField(() => [CustomField], { nullable: "items" })
  customFields(
    @Parent() owner: CustomFieldOwner,
    @Args("keys", { type: () => [String] }) keys: string[],
  ) {
    return this.customFieldService.read(owner, keys);
  }
}
