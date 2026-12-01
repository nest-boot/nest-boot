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
import { underscore } from "inflection";

import { CustomFieldDefinitionConnection } from "../dtos/custom-field-definition.connection.js";
import { CustomFieldDefinitionInput } from "../dtos/custom-field-definition.input.js";
import { CustomFieldDefinitionConnectionArgs } from "../dtos/custom-field-definition-connection.args.js";
import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import { CustomFieldRootResolver } from "../resolvers/custom-field-root.resolver.js";
import { customFieldOwnerNameSchema } from "../schemas/custom-field-owner-name.schema.js";
import { CustomFieldService } from "../services/custom-field.service.js";
import type { CustomFieldOwnerClass } from "../types/custom-field-owner-class.type.js";
import { getActiveWorkspaceRoles } from "./get-active-workspace-roles.util.js";

/**
 * Builds the enum and dependent GraphQL types for this application's owners.
 * @param owners - Registrations from the imported feature modules.
 * @param customFieldService - Service for the current application.
 * @returns The root resolver, or null when there are no registered owners.
 */
export function createCustomFieldRootResolver(
  owners: ReadonlyMap<string, CustomFieldOwnerClass>,
  customFieldService: CustomFieldService,
): CustomFieldRootResolver | null {
  if (!owners.size) {
    return null;
  }
  const ownerTypeEnum: Record<string, string> = {};
  for (const name of owners.keys()) {
    const value = underscore(
      customFieldOwnerNameSchema.parse(name),
    ).toUpperCase();
    if (Object.hasOwn(ownerTypeEnum, value)) {
      throw new Error(`Duplicate CustomFieldOwnerType enum value: ${value}`);
    }
    ownerTypeEnum[value] = name;
  }
  registerEnumType(ownerTypeEnum, { name: "CustomFieldOwnerType" });

  @InputType()
  class CreateCustomFieldDefinitionInput extends CustomFieldDefinitionInput {
    @Field(() => ownerTypeEnum) ownerType!: string;
  }
  @Resolver(() => CustomFieldDefinition)
  class CustomFieldResolver extends CustomFieldRootResolver {
    @ResolveField(() => ownerTypeEnum)
    ownerType(@Parent() definition: CustomFieldDefinition) {
      return definition.ownerType;
    }

    @ResolveField(() => [WorkspaceRole], { nullable: true })
    readRoles(@Parent() definition: CustomFieldDefinition) {
      return getActiveWorkspaceRoles(definition.readRoles);
    }

    @ResolveField(() => [WorkspaceRole], { nullable: true })
    writeRoles(@Parent() definition: CustomFieldDefinition) {
      return getActiveWorkspaceRoles(definition.writeRoles);
    }

    @Query(() => CustomFieldDefinitionConnection)
    customFieldDefinitions(
      @Args("ownerType", { type: () => ownerTypeEnum }) ownerType: string,
      @Args() args: CustomFieldDefinitionConnectionArgs,
    ) {
      return this.customFieldService.listDefinitions(ownerType, args);
    }
    @Mutation(() => CustomFieldDefinition)
    createCustomFieldDefinition(
      @Args("input", { type: () => CreateCustomFieldDefinitionInput })
      input: CreateCustomFieldDefinitionInput,
    ) {
      return this.customFieldService.createDefinition(input);
    }
  }
  return new CustomFieldResolver(customFieldService);
}
