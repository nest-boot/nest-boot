import type { Abstract } from "@nestjs/common";
import { GraphQLObjectType } from "graphql";

export interface ObjectTypeDefinition {
  target: Abstract<object>;
  type: GraphQLObjectType;
  isAbstract: boolean;
  interfaces: Abstract<object>[];
}
