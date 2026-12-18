import type { Abstract } from "@nestjs/common";
import { GraphQLInputObjectType } from "graphql";

export interface InputTypeDefinition {
  target: Abstract<object>;
  type: GraphQLInputObjectType;
  isAbstract: boolean;
}
