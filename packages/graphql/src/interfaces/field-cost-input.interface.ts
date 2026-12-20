import type { GraphQLField } from "graphql";

/** A selection priced during operation analysis. */
export interface FieldCostInput {
  field: GraphQLField;
  args: Record<string, unknown>;
  childCost: number;
  parent?: { field: GraphQLField; args: Record<string, unknown> };
}
