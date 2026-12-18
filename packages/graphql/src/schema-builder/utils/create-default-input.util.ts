import {
  type GraphQLInputType,
  isEnumType,
  isInputObjectType,
  isListType,
  isNonNullType,
} from "graphql";

/**
 * GraphQL 17 coerces declared defaults like client input, including nested defaults.
 * @param value Default supplied by the decorator or class initializer.
 * @param type Input type of the declaration.
 * @returns External input for GraphQL to coerce, or no default.
 */
export function createDefaultInput(value: unknown, type: GraphQLInputType) {
  return value === undefined ? undefined : { value: toInput(value, type) };
}

/**
 * @param value Value supplied by application code.
 * @param type Input type describing the value.
 * @returns External enum names and serialized dates, including inside lists and objects.
 */
function toInput(value: unknown, type: GraphQLInputType): unknown {
  if (value == null) {
    return value;
  }
  if (isNonNullType(type)) {
    return toInput(value, type.ofType);
  }
  if (isListType(type)) {
    return Array.isArray(value)
      ? value.map((item) => toInput(item, type.ofType))
      : toInput(value, type.ofType);
  }
  if (isEnumType(type)) {
    return type.getValues().find((item) => item.value === value)?.name ?? value;
  }
  if (isInputObjectType(type)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        const field = type.getFields()[key];
        return [key, field ? toInput(item, field.type) : item];
      }),
    );
  }
  return value instanceof Date ? type.coerceOutputValue(value) : value;
}
