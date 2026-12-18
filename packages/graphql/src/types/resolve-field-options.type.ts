import type { BaseTypeOptions } from "./base-type-options.type.js";
import type { ComplexityCallback } from "./complexity-callback.type.js";

/**
 * Interface defining options that can be passed to `@ResolveField()` decorator.
 */
export type ResolveFieldOptions<
  T = any,
  Result = unknown,
> = BaseTypeOptions<T> & {
  /**
   * Name of the field.
   */
  name?: string;
  /**
   * Description of the field.
   */
  description?: string;
  /**
   * Field deprecation reason (if deprecated).
   */
  deprecationReason?: string;
  /**
   * Field complexity options.
   */
  complexity?: number | ComplexityCallback<Result>;
};
