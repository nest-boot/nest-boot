import type { Abstract } from "@nestjs/common";
import { GraphQLScalarType } from "graphql";

export interface ScalarsTypeMap {
  type: Abstract<object>;
  scalar: GraphQLScalarType;
}
