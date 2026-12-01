import { Args, ID, Mutation, Query, Resolver } from "@nest-boot/graphql";

import { UpdateCustomFieldDefinitionInput } from "../dtos/update-custom-field-definition.input.js";
import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import { CustomFieldService } from "../services/custom-field.service.js";

@Resolver({ isAbstract: true })
export abstract class CustomFieldRootResolver {
  constructor(protected readonly customFieldService: CustomFieldService) {}
  @Query(() => CustomFieldDefinition, { nullable: true })
  customFieldDefinition(@Args("id", { type: () => ID }) id: string) {
    return this.customFieldService.getDefinition(id);
  }
  @Mutation(() => CustomFieldDefinition)
  updateCustomFieldDefinition(
    @Args("input", { type: () => UpdateCustomFieldDefinitionInput })
    input: UpdateCustomFieldDefinitionInput,
  ) {
    return this.customFieldService.updateDefinition(input);
  }
  @Mutation(() => ID)
  deleteCustomFieldDefinition(@Args("id", { type: () => ID }) id: string) {
    return this.customFieldService.deleteDefinition(id);
  }
}
