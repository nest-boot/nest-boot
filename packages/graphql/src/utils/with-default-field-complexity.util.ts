import type { GraphQLFieldConfig, GraphQLInputFieldConfig } from "graphql";
import { getNullableType, isObjectType } from "graphql";

import { RETURN_TYPE_FOR_COMPLEXITY } from "../constants/field-complexity-defaults.constants.js";

/**
 * Resolves Nest return-type metadata into GraphQL complexity extensions.
 * @template T - Input or output field configuration.
 * @param field - Original field configuration.
 * @returns The configuration to use in the mapped schema.
 */
export function withDefaultFieldComplexity<
  T extends GraphQLFieldConfig<unknown, unknown> | GraphQLInputFieldConfig,
>(field: T): T {
  const { [RETURN_TYPE_FOR_COMPLEXITY]: typeFn, ...extensions } =
    field.extensions ?? {};
  if (typeof typeFn !== "function") {
    return field;
  }
  if (
    extensions.complexity === undefined &&
    isObjectType(getNullableType(field.type))
  ) {
    const target: unknown = typeFn();
    if (typeof target === "function" && "complexity" in target) {
      const { complexity } = target;
      if (typeof complexity === "number" || typeof complexity === "function") {
        return { ...field, extensions: { ...extensions, complexity } };
      }
    }
  }
  return { ...field, extensions };
}
