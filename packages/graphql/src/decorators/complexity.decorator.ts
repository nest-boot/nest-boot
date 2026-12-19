import type { ComplexityEstimator } from "../types/complexity-estimator.type.js";
import { Extensions } from "./extensions.decorator.js";

export type Complexity<Result = unknown> = number | ComplexityEstimator<Result>;

/**
 * Sets a field cost or the default cost of fields returning a single object.
 * @template Result - Resolver result available during settlement.
 * @param complexity - Fixed field cost or estimator including child costs.
 * @returns A decorator for an object type, field or resolver method.
 */
export const Complexity = <Result = unknown>(complexity: Complexity<Result>) =>
  Extensions({ complexity });
