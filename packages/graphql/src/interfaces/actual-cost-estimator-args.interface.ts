import type { CostEstimatorArgs } from "./cost-estimator-args.interface.js";

export interface ActualCostEstimatorArgs<
  Result = unknown,
> extends CostEstimatorArgs {
  /** Resolver output before GraphQL projects the selected fields. */
  result: Result | null | undefined;
}
