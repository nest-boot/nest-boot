import type { GraphQLCompositeType, GraphQLField } from "graphql";

export interface CostEstimatorArgs {
  type: GraphQLCompositeType;
  field: GraphQLField;
  args: Record<string, any>;
  /** Effective arguments of the immediately enclosing field, empty at the root. */
  parentArgs: Record<string, any>;
  /** Total for the selected children, across all returned items during settlement. */
  childComplexity: number;
}
