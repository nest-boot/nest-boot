import type { BaseTypeOptions } from "./base-type-options.type.js";
import type { ComplexityCallback } from "./complexity-callback.type.js";

/**
 * Interface defining options that can be passed to `@Query()` decorator.
 */
export type QueryOptions<T = any, Result = unknown> = BaseTypeOptions<T> & {
  /**
   * Name of the query.
   */
  name?: string;
  /**
   * Description of the query.
   */
  description?: string;
  /**
   * Query deprecation reason (if deprecated).
   */
  deprecationReason?: string;
  /**
   * Query complexity options.
   */
  complexity?: number | ComplexityCallback<Result>;
};
