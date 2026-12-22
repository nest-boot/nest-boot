import type { EntityClass, EntityCtor } from "@mikro-orm/core";

import type { BaseEntity } from "../entities/base.entity.js";
import { getTenantScopes } from "./get-tenant-scopes.util.js";

/**
 * Resolves the owner entity declared by tenant mixins in a resource's class hierarchy.
 * @param resource - Resource class to inspect.
 * @returns The owner entity class, or undefined when no tenant mixin declares one.
 * @throws {Error} Different owner entity classes are declared in the hierarchy.
 */
export function getResourceOwnerType(
  resource: EntityClass<object>,
): EntityCtor<BaseEntity> | undefined {
  let owner: EntityCtor<BaseEntity> | undefined;
  for (const { entity } of getTenantScopes(resource)) {
    const declared = entity();
    if (owner && declared !== owner) {
      throw new Error(
        `Ambiguous resource ownership: ${owner.name} and ${declared.name}`,
      );
    }
    owner = declared;
  }
  return owner;
}
