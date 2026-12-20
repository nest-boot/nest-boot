import type { ListSize } from "../interfaces/list-size.interface.js";
import type { BaseTypeOptions } from "./base-type-options.type.js";
import type { Cost } from "./cost.type.js";

/**
 * Options shared by `@Query()` and `@Mutation()`.
 */
export type QueryOptions<T = any> = BaseTypeOptions<T> & {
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
  cost?: Cost<any>;
  listSize?: ListSize;
};
