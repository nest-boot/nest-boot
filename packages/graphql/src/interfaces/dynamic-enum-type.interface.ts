import type { DYNAMIC_ENUM_TYPE_METADATA } from "../graphql.constants.js";
import type { GraphQLEnumTypeOptions } from "./graphql-enum-type-options.interface.js";

/** Opaque reference shared by type functions and feature contributions. */
export interface DynamicEnumType {
  readonly [DYNAMIC_ENUM_TYPE_METADATA]: Readonly<GraphQLEnumTypeOptions>;
}
