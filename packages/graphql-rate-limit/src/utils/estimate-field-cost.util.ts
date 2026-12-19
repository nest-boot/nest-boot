import type {
  ActualCostEstimatorArgs,
  Complexity,
  CostEstimatorArgs,
} from "@nest-boot/graphql";
import {
  getNamedType,
  GraphQLError,
  isCompositeType,
  TypeNameMetaFieldDef,
} from "graphql";

/**
 * Prices a subtree using the same defaults and validation in both phases.
 * @param input - Concrete field, arguments, child cost and optional resolved value.
 * @param rootMutation - Whether to charge the mutation base cost.
 * @param defaultComplexity - Cost of an unconfigured leaf.
 * @returns Points for this field, including its children.
 * @throws {GraphQLError} If the calculated cost is invalid.
 */
export function estimateFieldCost(
  input: CostEstimatorArgs | ActualCostEstimatorArgs,
  rootMutation: boolean,
  defaultComplexity: number,
): number {
  const { field, childComplexity } = input;
  if (field === TypeNameMetaFieldDef) {
    return 0;
  }
  const configured = field.extensions.complexity as Complexity | undefined;
  let cost: number | undefined;
  if (typeof configured === "function") {
    cost = configured(input);
  } else if (typeof configured === "number") {
    cost = addCost(configured, childComplexity);
  } else if (configured) {
    cost =
      "result" in input ? configured.actual(input) : configured.estimate(input);
  }
  cost ??= rootMutation
    ? childComplexity
    : isCompositeType(getNamedType(field.type))
      ? 1 + childComplexity
      : defaultComplexity;
  return addCost(rootMutation ? 10 : 0, cost);
}

/**
 * @param left First cost component.
 * @param right Second cost component.
 * @returns The total without allowing either component to offset a negative cost.
 * @throws {GraphQLError} If either component is negative or the sum is not finite.
 */
function addCost(left: number, right: number): number {
  const total = left + right;
  if (left < 0 || right < 0 || !Number.isFinite(total)) {
    throw new GraphQLError(
      "Field complexity must be a finite non-negative number.",
      { extensions: { code: "BAD_USER_INPUT", http: { status: 400 } } },
    );
  }
  return total;
}
