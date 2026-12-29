import {
  GraphQLType,
  isEnumType,
  isInputObjectType,
  isListType,
  isNonNullType,
  isScalarType,
} from "graphql";

import { SCALAR_INPUT_CLONE_EXTENSION } from "../../graphql.constants.js";
import { isCopiedValue } from "./is-copied-value.util.js";

/**
 * @param value Value to process.
 * @param type GraphQL type of the value.
 * @param copies Copies on the active path, to preserve cycles.
 * @returns Independent copy preserving enum identity.
 */
export function cloneValue<T>(
  value: T,
  type: GraphQLType | undefined,
  copies: Map<unknown, unknown>,
): T {
  const nullable = isNonNullType(type) ? type.ofType : type;
  // GraphQL serializes object-valued enum members by reference.
  if (isEnumType(nullable) || !isCopiedValue(value)) {
    return value;
  }
  if (copies.has(value)) {
    return copies.get(value) as T;
  }
  // A scalar can keep private metadata keyed by object identity. Let it
  // associate the isolated value without changing how arguments are copied.
  if (isScalarType(nullable)) {
    const onClone = nullable.extensions[SCALAR_INPUT_CLONE_EXTENSION];
    if (typeof onClone === "function") {
      const copy = cloneValue(value, undefined, copies);
      onClone(value, copy);
      return copy;
    }
  }
  if (value instanceof Date) {
    return new Date(value.getTime()) as T;
  }
  if (Array.isArray(value)) {
    const copy: unknown[] = [];
    copies.set(value, copy);
    const itemType = isListType(nullable) ? nullable.ofType : undefined;
    value.forEach((item) => copy.push(cloneValue(item, itemType, copies)));
    copies.delete(value);
    return copy as T;
  }
  const copy = Object.create(Object.getPrototypeOf(value));
  copies.set(value, copy);
  const fields = isInputObjectType(nullable) ? nullable.getFields() : undefined;
  for (const key of Object.keys(value)) {
    copy[key] = cloneValue(value[key], fields?.[key]?.type, copies);
  }
  // GraphQL 17 memoizes defaults. Sibling inputs must not share a mutable copy.
  copies.delete(value);
  return copy;
}
