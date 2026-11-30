import { Resolver } from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";

import type { CustomFieldOwner } from "../interfaces/custom-field-owner.interface.js";
import { CustomFieldOwnerResolver } from "../resolvers/custom-field-owner.resolver.js";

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
