import { SetMetadata } from "@nestjs/common";

import type { AuthResourceScopeType } from "../types/auth-resource-scope-type.type.js";

export const AUTH_RESOURCE_SCOPE = Symbol("AUTH_RESOURCE_SCOPE");

/**
 * Declares the ownership boundary of a resource or a scoped connection.
 * @param scope - Authentication principal owning the resource.
 * @returns A class decorator recording the scope for feature registration.
 */
export function AuthResourceScope(
  scope: AuthResourceScopeType,
): ClassDecorator {
  return SetMetadata(AUTH_RESOURCE_SCOPE, scope);
}
