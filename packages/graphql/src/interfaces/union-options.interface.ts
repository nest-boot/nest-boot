import { Type } from "@nestjs/common";

import type { ResolveTypeFn } from "../types/resolve-type-fn.type.js";

/**
 * Interface defining options that can be passed to `createUnionType` function.
 */
export interface UnionOptions<
  T extends readonly Type<unknown>[] = Type<unknown>[],
> {
  /**
   * Name of the union.
   */
  name?: string;
  /**
   * Description of the union.
   */
  description?: string;
  /**
   * Custom implementation of the "resolveType" function.
   */
  resolveType?: ResolveTypeFn;
  /**
   * Types that the union consist of.
   */
  types: () => T;
  /**
   * An array of directive SDL strings (e.g. `['@tag(name: "internal")']`) to be
   * applied on the generated union type.
   */
  directives?: string[];
}
