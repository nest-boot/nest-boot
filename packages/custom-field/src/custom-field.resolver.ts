import {
  Args,
  Field,
  ID,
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

import {
  CreateCustomFieldDefinitionInputBase,
  CustomField,
  HasCustomFields,
  SetCustomFieldsInputBase,
  SetCustomFieldsPayload,
  UpdateCustomFieldDefinitionInput,
} from "./custom-field.dto.js";
import type {
  CustomFieldOwner,
  CustomFieldRegistration,
} from "./custom-field.registry.js";
import { CustomFieldService } from "./custom-field.service.js";
import { CustomFieldDefinition } from "./entities/custom-field-definition.entity.js";
import { ownerName } from "./validation.js";

@Resolver({ isAbstract: true })
export abstract class CustomFieldRootResolver {
  constructor(protected readonly customFieldService: CustomFieldService) {}
  @Query(() => CustomFieldDefinition, { nullable: true })
  customFieldDefinition(@Args("id", { type: () => ID }) id: string) {
    return this.customFieldService.definition(id);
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

/**
 * Builds the enum and dependent GraphQL types for this application's owners.
 * @param owners - Registrations from the imported feature modules.
 * @param customFieldService - Service for the current application.
 * @returns The root resolver, or null when there are no registered owners.
 */
export function createCustomFieldRootResolver(
  owners: ReadonlyMap<string, CustomFieldRegistration>,
  customFieldService: CustomFieldService,
): CustomFieldRootResolver | null {
  if (!owners.size) {
    return null;
  }
  const ownerTypeEnum: Record<string, string> = {};
  for (const name of owners.keys()) {
    const value = underscore(ownerName.parse(name)).toUpperCase();
    if (Object.hasOwn(ownerTypeEnum, value)) {
      throw new Error(`Duplicate CustomFieldOwnerType enum value: ${value}`);
    }
    ownerTypeEnum[value] = name;
  }
  registerEnumType(ownerTypeEnum, { name: "CustomFieldOwnerType" });

  @InputType()
  class SetCustomFieldsInput extends SetCustomFieldsInputBase {
    @Field(() => ownerTypeEnum) ownerType!: string;
  }
  @InputType()
  class CreateCustomFieldDefinitionInput extends CreateCustomFieldDefinitionInputBase {
    @Field(() => ownerTypeEnum) ownerType!: string;
  }
  @Resolver(() => CustomFieldDefinition)
  class CustomFieldResolver extends CustomFieldRootResolver {
    @ResolveField(() => ownerTypeEnum)
    ownerType(@Parent() definition: CustomFieldDefinition) {
      return definition.ownerType;
    }

    @Query(() => [CustomFieldDefinition])
    customFieldDefinitions(
      @Args("ownerType", { type: () => ownerTypeEnum }) ownerType: string,
    ) {
      return this.customFieldService.definitions(ownerType);
    }
    @Mutation(() => CustomFieldDefinition)
    createCustomFieldDefinition(
      @Args("input", { type: () => CreateCustomFieldDefinitionInput })
      input: CreateCustomFieldDefinitionInput,
    ) {
      return this.customFieldService.createDefinition(input);
    }
    @Mutation(() => SetCustomFieldsPayload)
    setCustomFields(
      @Args("input", { type: () => SetCustomFieldsInput })
      input: SetCustomFieldsInput,
    ) {
      return this.customFieldService.set(input);
    }
  }
  return new CustomFieldResolver(customFieldService);
}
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

/**
 * Binds the interface fields to a concrete GraphQL object type.
 * @param entity - Registered resource class.
 * @returns A resolver for that resource.
 */
export function createCustomFieldResolver(entity: Type<CustomFieldOwner>) {
  @Resolver(() => entity)
  class EntityFieldsResolver extends CustomFieldOwnerResolver {}
  return EntityFieldsResolver;
}
