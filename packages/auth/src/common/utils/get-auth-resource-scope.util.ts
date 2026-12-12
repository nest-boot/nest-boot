import type { EntityClass } from "@mikro-orm/core";
import { getResourceOwnerType } from "@nest-boot/database";

import { User } from "../../core/entities/user.entity.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { AUTH_RESOURCE_SCOPE } from "../decorators/auth-resource-scope.decorator.js";
import type { AuthResourceScopeType } from "../types/auth-resource-scope-type.type.js";

/**
 * Resolves an explicit scope or the user/workspace scope of a tenant-owned resource.
 * @param target - Class whose ownership boundary should be resolved.
 * @returns The declared scope or undefined for an unmarked class.
 * @throws {Error} Conflicting ownership markers are inherited.
 */
export function getAuthResourceScope(
  target: EntityClass<object>,
): AuthResourceScopeType | undefined {
  const scopes = new Set<AuthResourceScopeType>();
  const owner = getResourceOwnerType(target);
  if (owner === User) {
    scopes.add("user");
  } else if (owner === Workspace) {
    scopes.add("workspace");
  }
  let current: object | null = target;
  while (current) {
    const scope = Reflect.getOwnMetadata(AUTH_RESOURCE_SCOPE, current) as
      | AuthResourceScopeType
      | undefined;
    if (scope) {
      scopes.add(scope);
    }
    current = Object.getPrototypeOf(current) as object | null;
  }
  if (scopes.size > 1) {
    throw new Error(
      "Ambiguous resource ownership: declare the scope on the public connection",
    );
  }
  return scopes.values().next().value;
}
