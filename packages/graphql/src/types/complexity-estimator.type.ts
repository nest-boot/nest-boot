import type { ComplexityEstimatorArgs } from "../interfaces/complexity-estimator-args.interface.js";

export type ComplexityEstimator = (
  options: ComplexityEstimatorArgs,
  // eslint-disable-next-line @typescript-eslint/no-invalid-void-type -- Estimators may decline to assign a cost by returning nothing.
) => number | void;
