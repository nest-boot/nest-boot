import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";

import {
  CreateCustomFieldDefinitionInput,
  CustomField,
  HasCustomFields,
  SetCustomFieldsInput,
  SetCustomFieldsPayload,
  UpdateCustomFieldDefinitionInput,
} from "./custom-field.dto.js";
import type { CustomFieldOwner } from "./custom-field.registry.js";
import { CustomFieldService } from "./custom-field.service.js";
import { CustomFieldDefinition } from "./entities/custom-field-definition.entity.js";

@Resolver()
export class CustomFieldResolver {
  constructor(private readonly customFieldService: CustomFieldService) {}
  @Query(() => [CustomFieldDefinition])
  customFieldDefinitions(
    @Args("entityType", { type: () => String }) entityType: string,
  ) {
    return this.customFieldService.definitions(entityType);
  }
  @Query(() => CustomFieldDefinition, { nullable: true })
  customFieldDefinition(@Args("id", { type: () => ID }) id: string) {
    return this.customFieldService.definition(id);
  }
  @Mutation(() => CustomFieldDefinition)
  createCustomFieldDefinition(
    @Args("input") input: CreateCustomFieldDefinitionInput,
  ) {
    return this.customFieldService.createDefinition(input);
  }
  @Mutation(() => CustomFieldDefinition)
  updateCustomFieldDefinition(
    @Args("input") input: UpdateCustomFieldDefinitionInput,
  ) {
    return this.customFieldService.updateDefinition(input);
  }
  @Mutation(() => ID)
  deleteCustomFieldDefinition(@Args("id", { type: () => ID }) id: string) {
    return this.customFieldService.deleteDefinition(id);
  }
  @Mutation(() => SetCustomFieldsPayload)
  setCustomFields(@Args("input") input: SetCustomFieldsInput) {
    return this.customFieldService.set(input);
  }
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
