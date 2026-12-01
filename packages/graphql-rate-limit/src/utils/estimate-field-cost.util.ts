import type { FieldComplexityEstimatorArgs } from "@nest-boot/graphql";
import type {
  ComplexityEstimator,
  ComplexityEstimatorArgs,
} from "graphql-query-complexity";

/**
 * Returns the first cost assigned by the configured estimators.
 * @param estimators - Estimators ordered by priority.
 * @param field - The field and its calculated child cost.
 * @returns The selected field cost, if an estimator supplied one.
 */
export function estimateFieldCost(
  estimators: ComplexityEstimator[],
  field: ComplexityEstimatorArgs & FieldComplexityEstimatorArgs,
): number | undefined {
  for (const estimator of estimators) {
    const cost = estimator(field);
    if (typeof cost === "number" && !Number.isNaN(cost)) {
      return cost;
    }
  }
}
