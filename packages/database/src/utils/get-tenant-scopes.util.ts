import type { EntityClass } from "@mikro-orm/core";

import { TENANT_SCOPE } from "../database.constants.js";
import type { TenantScope } from "../interfaces/tenant-scope.interface.js";

/**
 * Lists tenant mixins in base-to-derived order without evaluating deferred entities.
 * @param resource - Entity or abstract class carrying the tenant relations.
 * @returns The scopes to reproduce on a dependent table.
 */
export function getTenantScopes(
  resource: EntityClass<object>,
): readonly TenantScope[] {
  const scopes: TenantScope[] = [];
  let current: object | null = resource;
  while (typeof current === "function") {
    const scope = Reflect.getOwnMetadata(TENANT_SCOPE, current) as
      | TenantScope
      | undefined;
    if (scope) {
      scopes.unshift(scope);
    }
    current = Object.getPrototypeOf(current) as object | null;
  }
  return scopes;
}
