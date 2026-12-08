import { Args, ID, Mutation, Query, Resolver } from "@nest-boot/graphql";

import { UpdateCustomFieldDefinitionInput } from "../dtos/update-custom-field-definition.input.js";
import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import { CustomFieldService } from "../services/custom-field.service.js";

@Resolver({ isAbstract: true })
export abstract class CustomFieldRootResolver {
  constructor(protected readonly customFieldService: CustomFieldService) {}
  @Query(() => CustomFieldDefinition, {
    nullable: true,
    description:
      "Finds an active custom field definition in the current workspace by UUID, or returns null if not found.",
  })
  customFieldDefinition(
    @Args("id", {
      type: () => ID,
      description: "The UUID of the custom field definition to fetch.",
    })
    id: string,
  ) {
    return this.customFieldService.getDefinition(id);
  }
  @Mutation(() => CustomFieldDefinition, {
    description:
      "Updates an existing custom field definition in the current workspace.",
  })
  updateCustomFieldDefinition(
    @Args("input", {
      type: () => UpdateCustomFieldDefinitionInput,
      description:
        "The target definition UUID and partial metadata or role changes to apply.",
    })
    input: UpdateCustomFieldDefinitionInput,
  ) {
    return this.customFieldService.updateDefinition(input);
  }
  @Mutation(() => ID, {
    description:
      "Soft-deletes a custom field definition in the current workspace and returns its UUID.",
  })
  deleteCustomFieldDefinition(
    @Args("id", {
      type: () => ID,
      description: "The UUID of the custom field definition to delete.",
    })
    id: string,
  ) {
    return this.customFieldService.deleteDefinition(id);
  }
}
