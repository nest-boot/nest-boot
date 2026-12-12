import type { EntityClass, EntityCtor } from "@mikro-orm/core";

import { RESOURCE_OWNER_TYPE } from "../database.constants.js";
import type { BaseEntity } from "../entities/base.entity.js";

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
  let current: object | null = resource;
  while (typeof current === "function") {
    const resolve = Reflect.getOwnMetadata(RESOURCE_OWNER_TYPE, current) as
      | (() => EntityCtor<BaseEntity>)
      | undefined;
    if (resolve) {
      const declared = resolve();
      if (owner && declared !== owner) {
        throw new Error(
          `Ambiguous resource ownership: ${owner.name} and ${declared.name}`,
        );
      }
      owner = declared;
    }
    current = Object.getPrototypeOf(current) as object | null;
  }
  return owner;
}
