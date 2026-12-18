import type { Abstract } from "@nestjs/common";

import type { ResolveTypeFn } from "../types/resolve-type-fn.type.js";

/**
 * Interface defining options that can be passed to `@InterfaceType()` decorator.
 */
export interface InterfaceTypeOptions {
  /**
   * Description of the argument.
   */
  description?: string;
  /**
   * If `true`, type will not be registered in the schema.
   */
  isAbstract?: boolean;
  /**
   * Custom implementation of the "resolveType" function.
   */
  resolveType?: ResolveTypeFn;
  /**
   * Interfaces implemented by this interface.
   */
  implements?:
    | Abstract<object>
    | Abstract<object>[]
    | (() => Abstract<object> | Abstract<object>[]);
}
