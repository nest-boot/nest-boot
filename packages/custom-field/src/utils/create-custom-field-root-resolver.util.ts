import { WorkspaceRole } from "@nest-boot/auth";
import {
  Args,
  Field,
  InputType,
  Mutation,
  Parent,
  Query,
  registerEnumType,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";
import { underscore } from "inflection";

import { CustomFieldDefinitionConnection } from "../dtos/custom-field-definition.connection.js";
import { CustomFieldDefinitionInput } from "../dtos/custom-field-definition.input.js";
import { CustomFieldDefinitionConnectionArgs } from "../dtos/custom-field-definition-connection.args.js";
import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import type { CustomFieldRootResolver } from "../resolvers/custom-field-root.resolver.js";
import { customFieldOwnerNameSchema } from "../schemas/custom-field-owner-name.schema.js";
import type { CustomFieldOwnerClass } from "../types/custom-field-owner-class.type.js";
import { getActiveWorkspaceRoles } from "./get-active-workspace-roles.util.js";

/**
 * Builds the enum and dependent GraphQL types for this application's owners.
 * @param owners - Registrations from the imported feature modules.
 * @param Base - Resolver base providing the shared handlers and service.
 * @returns The decorated class for this application.
 */
export function createCustomFieldRootResolver(
  owners: ReadonlyMap<string, CustomFieldOwnerClass>,
  Base: Type<CustomFieldRootResolver>,
): Type<CustomFieldRootResolver> {
  const ownerTypeEnum: Record<string, string> = {};
  const ownerTypeValuesMap: Record<string, { description: string }> = {};
  for (const name of owners.keys()) {
    const value = underscore(
      customFieldOwnerNameSchema.parse(name),
    ).toUpperCase();
    if (Object.hasOwn(ownerTypeEnum, value)) {
      throw new Error(`Duplicate CustomFieldOwnerType enum value: ${value}`);
    }
    ownerTypeEnum[value] = name;
    ownerTypeValuesMap[value] = {
      description: `Custom fields attached to \`${name}\` resources.`,
    };
  }
  registerEnumType(ownerTypeEnum, {
    name: "CustomFieldOwnerType",
    description:
      "Domain resource types in this application that support workspace custom field definitions.",
    valuesMap: ownerTypeValuesMap,
  });

  @InputType({
    description:
      "The target resource type, key, data type, validation rules, and role permissions for creating a new workspace custom field definition.",
  })
  class CreateCustomFieldDefinitionInput extends CustomFieldDefinitionInput {
    @Field(() => ownerTypeEnum, {
      description:
        "The domain resource type that will own values for this custom field definition. Cannot be changed after creation.",
    })
    ownerType!: string;
  }
  @Resolver(() => CustomFieldDefinition)
  class CustomFieldResolver extends Base {
    @ResolveField(() => ownerTypeEnum, {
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

    @Query(() => CustomFieldDefinitionConnection, {
      description:
        "Lists active custom field definitions configured in the current workspace for the specified `ownerType`.",
    })
    customFieldDefinitions(
      @Args("ownerType", {
        type: () => ownerTypeEnum,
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
  }
  return CustomFieldResolver;
}
