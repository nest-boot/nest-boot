import type { BaseTypeOptions } from "./base-type-options.type.js";
import type { Complexity } from "./complexity.type.js";

/**
 * Options shared by `@Query()` and `@Mutation()`.
 */
export type QueryOptions<T = any, Result = unknown> = BaseTypeOptions<T> & {
  /**
   * Name of the root field.
   */
  name?: string;
  /**
   * Description of the root field.
   */
  description?: string;
  /**
   * Field deprecation reason.
   */
  deprecationReason?: string;
  /**
   * Cost of the result, excluding the fixed mutation base cost.
   */
  complexity?: Complexity<Result>;
};
