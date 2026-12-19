import type { Complexity } from "../types/complexity.type.js";
import type { ResolvedValue } from "../types/resolved-value.type.js";
import type { ReturnTypeFuncValue } from "../types/return-type-func-value.type.js";

/**
 * Infers the resolver result for reusable field pricing.
 * @param _type - The return type reference, such as a class or a list of that class.
 * @param pricing - Cost configuration for this return type.
 * @returns The original configuration.
 */
export function defineComplexity<T extends ReturnTypeFuncValue>(
  _type: T,
  pricing: Complexity<ResolvedValue<NoInfer<T>>>,
): Complexity<ResolvedValue<T>> {
  return pricing;
}
