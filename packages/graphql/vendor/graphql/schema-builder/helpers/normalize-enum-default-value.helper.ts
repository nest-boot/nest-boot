import { getNamedType, GraphQLInputType, isEnumType } from "graphql";

/** Convert a default enum key to the value of the enum in this schema (#3618). */
export function normalizeEnumDefaultValue<T>(
  defaultValue: T,
  type: GraphQLInputType,
): T {
  if (defaultValue == null) return defaultValue;
  const named = getNamedType(type);
  if (!isEnumType(named)) return defaultValue;

  const translate = (value: unknown) => {
    if (
      typeof value !== "string" ||
      named.getValues().some((item) => item.value === value)
    ) {
      return value;
    }
    const member = named.getValue(value);
    return member ? member.value : value;
  };
  return (
    Array.isArray(defaultValue)
      ? defaultValue.map(translate)
      : translate(defaultValue)
  ) as T;
}
