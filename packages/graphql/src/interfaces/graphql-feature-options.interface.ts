import type { GraphQLEnumOptions } from "./graphql-enum-options.interface.js";

export interface GraphQLFeatureOptions {
  /** Additional schema types, including implementations of interfaces and types referenced by name. */
  types?: readonly (object | symbol)[];
  /** Enums documented with describeEnumType or dynamic contributions with values. Add the reference to types to expose it unconditionally. */
  enums?: readonly (GraphQLEnumOptions | Record<string, string | number>)[];
}
