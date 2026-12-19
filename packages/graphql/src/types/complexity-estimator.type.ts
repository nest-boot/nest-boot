import type { FieldComplexityEstimatorArgs } from "./field-complexity-estimator-args.type.js";

export type ComplexityEstimator<Result = unknown> = (
  options: FieldComplexityEstimatorArgs<Result>,
  // eslint-disable-next-line @typescript-eslint/no-invalid-void-type -- Estimators may decline to assign a cost by returning nothing.
) => number | void;
