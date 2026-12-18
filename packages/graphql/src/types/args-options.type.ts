import type { BaseTypeOptions } from "./base-type-options.type.js";

/**
 * Interface defining options that can be passed to `@Args()` decorator.
 */
export type ArgsOptions<T = any> = BaseTypeOptions<T> & {
  /**
   * Name of the argument.
   */
  name?: string;
  /**
   * Description of the argument.
   */
  description?: string;
  /**
   * Argument deprecation reason (if deprecated).
   */
  deprecationReason?: string;
  /**
   * Abstract<object> that returns a reference to the arguments host class.
   */
  type?: () => any;
};
