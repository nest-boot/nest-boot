import { SetMetadata } from "@nestjs/common";

import type { CustomViewScopeType } from "../types/custom-view-scope-type.type.js";

export const CUSTOM_VIEW_SCOPE = Symbol("CUSTOM_VIEW_SCOPE");

/**
 * Declares the ownership boundary of a resource or a scoped connection.
 * @param scope - Scope where views of this resource are saved.
 * @returns A class decorator recording the scope for feature registration.
 */
export function CustomViewScope(scope: CustomViewScopeType): ClassDecorator {
  return SetMetadata(CUSTOM_VIEW_SCOPE, scope);
}
