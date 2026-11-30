import type { ComplexityEstimator } from "@nestjs/graphql";

import type { FieldComplexityEstimatorArgs } from "./field-complexity-estimator-args.type.js";

export type ComplexityCallback<Result> = (
  args: FieldComplexityEstimatorArgs<Result>,
) => ReturnType<ComplexityEstimator>;
