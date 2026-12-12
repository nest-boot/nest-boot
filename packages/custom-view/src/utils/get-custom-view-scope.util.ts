import type { EntityClass } from "@mikro-orm/core";
import { User, Workspace } from "@nest-boot/auth";
import { getResourceOwnerType } from "@nest-boot/database";

import { CUSTOM_VIEW_SCOPE } from "../decorators/custom-view-scope.decorator.js";
import type { CustomViewScopeType } from "../types/custom-view-scope-type.type.js";

/**
 * Resolves an explicit scope or the user/workspace scope of a tenant-owned resource.
 * @param target - Class whose ownership boundary should be resolved.
 * @returns The declared scope or undefined for an unmarked class.
 * @throws {Error} Conflicting ownership markers are inherited.
 */
export function getCustomViewScope(
  target: EntityClass<object>,
): CustomViewScopeType | undefined {
  const owner = getResourceOwnerType(target);
  let scope: CustomViewScopeType | undefined;
  if (owner === User) {
    scope = "user";
  }
  if (owner === Workspace) {
    scope = "workspace";
  }
  for (
    let current: object | null = target;
    typeof current === "function";
    current = Object.getPrototypeOf(current) as object | null
  ) {
    const declared = Reflect.getOwnMetadata(CUSTOM_VIEW_SCOPE, current) as
      | CustomViewScopeType
      | undefined;
    if (declared && scope && declared !== scope) {
      throw new Error(
        "Ambiguous resource ownership: declare the scope on the public connection",
      );
    }
    scope ??= declared;
  }
  return scope;
}
