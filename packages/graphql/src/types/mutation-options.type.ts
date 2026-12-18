import type { BaseTypeOptions } from "./base-type-options.type.js";
import type { ComplexityCallback } from "./complexity-callback.type.js";

/**
 * Interface defining options that can be passed to `@Mutation()` decorator.
 */
export type MutationOptions<T = any, Result = unknown> = BaseTypeOptions<T> & {
  /** Base cost of executing this mutation. Defaults to 10. */
  mutationComplexity?: number;
  /**
   * Name of the mutation.
   */
  name?: string;
  /**
   * Description of the mutation.
   */
  description?: string;
  /**
   * Mutation deprecation reason (if deprecated).
   */
  deprecationReason?: string;
  /**
   * Mutation complexity options.
   */
  complexity?: number | ComplexityCallback<Result>;
};
