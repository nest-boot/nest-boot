import type { ActualCostEstimator } from "./actual-cost-estimator.type.js";
import type { CostEstimator } from "./cost-estimator.type.js";

/** Numbers add to child costs. Estimators return the entire subtree cost. */
export type Complexity<Result = unknown> =
  | number
  | CostEstimator
  | { estimate: CostEstimator; actual: ActualCostEstimator<Result> };
