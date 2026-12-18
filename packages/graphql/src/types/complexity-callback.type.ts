import type { ComplexityEstimator } from "./complexity-estimator.type.js";
import type { FieldComplexityEstimatorArgs } from "./field-complexity-estimator-args.type.js";

export type ComplexityCallback<Result> = (
  args: FieldComplexityEstimatorArgs<Result>,
) => ReturnType<ComplexityEstimator>;
