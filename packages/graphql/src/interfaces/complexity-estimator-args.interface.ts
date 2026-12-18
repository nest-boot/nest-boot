import { GraphQLCompositeType, GraphQLField } from "graphql";

export interface ComplexityEstimatorArgs {
  type: GraphQLCompositeType;
  field: GraphQLField;
  args: Record<string, any>;
  childComplexity: number;
}
