import type { CostEstimatorArgs } from "../interfaces/cost-estimator-args.interface.js";

export type CostEstimator = (options: CostEstimatorArgs) => number | undefined;
