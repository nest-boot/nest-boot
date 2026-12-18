import { GraphQLType } from "graphql";

import { cloneValue } from "./clone-value.util.js";

/**
 * Copies mutable GraphQL values for a single resolver invocation.
 * Plain arrays, plain objects, instances
 * of the classes of the schema (e.g., of an `@InputType()` class, they keep
 * their prototype; their constructor is not run) and `Date`s are copied,
 * together with the ones they hold. Other class instances (e.g., the internal
 * value of a custom scalar) and primitives are returned as they are.
 * @param value Value to process.
 * @param type GraphQL type of the value.
 * @returns Copy preserving object-valued enum members.
 */
export function cloneGraphQLValue<T>(value: T, type: GraphQLType): T {
  return cloneValue(value, type, new Map());
}
