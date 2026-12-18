import type { Abstract } from "@nestjs/common";
import { GraphQLInterfaceType } from "graphql";

export interface InterfaceTypeDefinition {
  target: Abstract<object>;
  type: GraphQLInterfaceType;
  isAbstract: boolean;
  interfaces: Abstract<object>[];
}
