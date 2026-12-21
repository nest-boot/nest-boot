import type { GraphQLEnumValueConfigMap } from "graphql";

import type { DynamicEnumType } from "./dynamic-enum-type.interface.js";

/** Dynamic enum members contributed by one feature for the current application. */
export interface GraphQLEnumOptions {
  type: DynamicEnumType;
  values: GraphQLEnumValueConfigMap;
  name?: never;
  description?: never;
  directives?: never;
  valuesMap?: never;
}
