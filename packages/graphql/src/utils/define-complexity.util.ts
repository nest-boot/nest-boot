import type { ComplexityEstimator } from "../types/complexity-estimator.type.js";
import type { ResolvedValue } from "../types/resolved-value.type.js";
import type { ReturnTypeFuncValue } from "../types/return-type-func-value.type.js";

/**
 * Defines a reusable field complexity callback with a typed resolver result.
 * @param _type - The return type reference, such as a class or a list of that class.
 * @param callback - The field complexity callback.
 * @returns The original callback.
 */
export function defineComplexity<T extends ReturnTypeFuncValue>(
  _type: T,
  callback: ComplexityEstimator<ResolvedValue<NoInfer<T>>>,
): ComplexityEstimator<ResolvedValue<T>> {
  return callback;
}
