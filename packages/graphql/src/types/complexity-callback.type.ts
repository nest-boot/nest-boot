import type { ComplexityEstimator } from "#engine/graphql/index.js";

import type { FieldComplexityEstimatorArgs } from "./field-complexity-estimator-args.type.js";

export type ComplexityCallback<Result> = (
  args: FieldComplexityEstimatorArgs<Result>,
) => ReturnType<ComplexityEstimator>;
