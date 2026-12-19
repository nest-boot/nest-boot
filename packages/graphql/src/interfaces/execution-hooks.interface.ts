import type { GraphQLResolveInfo } from "graphql";

import type { ComplexityEstimatorArgs } from "./complexity-estimator-args.interface.js";

interface FieldExecution {
  /** Observe the result and the effective arguments before resolver-local changes. */
  complete(result: unknown, args: Record<string, unknown>): void;
}

/** Execution hooks for ordinary operations and subscription events. */
export interface ExecutionHooks {
  /** Estimate a concrete selection before and after argument preparation. */
  estimateField?: (
    input: ComplexityEstimatorArgs,
    rootMutation: boolean,
  ) => number;
  /** Check the initial estimate before loading any external arguments. */
  onPlan?(cost: number): void;
  /** Accept the final cost before running any resolver. */
  onPrepared?(cost: number): Promise<void>;
  /** Called after filtering and before executing the event's root field. */
  onEvent?(info: GraphQLResolveInfo): void | Promise<void>;
  /** Supply a completion callback, or skip it. */
  onField(info: GraphQLResolveInfo): FieldExecution | false;
}
