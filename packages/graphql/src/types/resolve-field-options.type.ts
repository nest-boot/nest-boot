import type { ListSize } from "../interfaces/list-size.interface.js";
import type { BaseTypeOptions } from "./base-type-options.type.js";
import type { Cost } from "./cost.type.js";

/**
 * Interface defining options that can be passed to `@ResolveField()` decorator.
 */
export type ResolveFieldOptions<T = any> = BaseTypeOptions<T> & {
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
   * Field cost options.
   */
  cost?: Cost<any>;
  listSize?: ListSize;
};
