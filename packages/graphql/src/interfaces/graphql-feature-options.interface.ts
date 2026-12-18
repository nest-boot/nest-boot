import type { GraphQLEnumOptions } from "../types/graphql-enum-options.type.js";

export interface GraphQLFeatureOptions {
  /** Additional schema types, including implementations of interfaces and types referenced by name. */
  types?: readonly (object | symbol)[];
  /** Enum definitions used by fields. Add the reference to types to expose it unconditionally. */
  enums?: readonly GraphQLEnumOptions[];
}
