import { WorkspaceRole } from "@nest-boot/auth";
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";

import { CreateCustomFieldDefinitionInput } from "../dtos/create-custom-field-definition.input.js";
import { CustomFieldDefinitionConnection } from "../dtos/custom-field-definition.connection.js";
import { CustomFieldDefinitionConnectionArgs } from "../dtos/custom-field-definition-connection.args.js";
import { UpdateCustomFieldDefinitionInput } from "../dtos/update-custom-field-definition.input.js";
import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import { CustomFieldService } from "../services/custom-field.service.js";
import { getActiveWorkspaceRoles } from "../utils/get-active-workspace-roles.util.js";
import { CustomFieldOwnerType } from "../utils/register-custom-field-owner-enum.util.js";

@Resolver(() => CustomFieldDefinition)
export class CustomFieldRootResolver {
  constructor(private readonly customFieldService: CustomFieldService) {}

  @ResolveField(() => CustomFieldOwnerType, {
    description:
      "The domain resource type that owns values for this custom field definition.",
  })
  ownerType(@Parent() definition: CustomFieldDefinition) {
    return definition.ownerType;
  }

  @ResolveField(() => [WorkspaceRole], {
    nullable: true,
    description:
      "Workspace roles permitted to read values of this custom field, or null when readable by all workspace roles.",
  })
  readRoles(@Parent() definition: CustomFieldDefinition) {
    return getActiveWorkspaceRoles(definition.readRoles);
  }

  @ResolveField(() => [WorkspaceRole], {
    nullable: true,
    description:
      "Workspace roles permitted to modify values of this custom field (must be a subset of `readRoles`), or null when writable by all workspace roles.",
  })
  writeRoles(@Parent() definition: CustomFieldDefinition) {
    return getActiveWorkspaceRoles(definition.writeRoles);
  }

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

  @Query(() => CustomFieldDefinitionConnection, {
    description:
      "Lists active custom field definitions configured in the current workspace for the specified `ownerType`.",
  })
  customFieldDefinitions(
    @Args("ownerType", {
      type: () => CustomFieldOwnerType,
      description:
        "The domain resource type whose custom field definitions should be listed.",
    })
    ownerType: string,
    @Args() args: CustomFieldDefinitionConnectionArgs,
  ) {
    return this.customFieldService.listDefinitions(ownerType, args);
  }

  @Mutation(() => CustomFieldDefinition, {
    description:
      "Creates a new custom field definition for a domain resource type in the current workspace.",
  })
  createCustomFieldDefinition(
    @Args("input", {
      type: () => CreateCustomFieldDefinitionInput,
      description: "The custom field definition details to create.",
    })
    input: CreateCustomFieldDefinitionInput,
  ) {
    return this.customFieldService.createDefinition(input);
  }

  @Mutation(() => CustomFieldDefinition, {
    description:
      "Updates an existing custom field definition in the current workspace.",
  })
  updateCustomFieldDefinition(
    @Args("input", {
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
