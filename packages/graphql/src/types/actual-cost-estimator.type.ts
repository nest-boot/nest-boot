import type { ActualCostEstimatorArgs } from "../interfaces/actual-cost-estimator-args.interface.js";

export type ActualCostEstimator<Result> = (
  options: ActualCostEstimatorArgs<Result>,
) => number | undefined;
