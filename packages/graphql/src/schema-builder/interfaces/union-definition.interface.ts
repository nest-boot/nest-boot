import { GraphQLUnionType } from "graphql";

export interface UnionDefinition {
  id: symbol;
  type: GraphQLUnionType;
}
