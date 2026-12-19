import type { ComplexityEstimator } from "./complexity-estimator.type.js";

export type Complexity<Result = unknown> = number | ComplexityEstimator<Result>;
