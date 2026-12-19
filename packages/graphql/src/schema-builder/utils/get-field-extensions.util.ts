import { getNullableType, type GraphQLOutputType, isObjectType } from "graphql";

/**
 * Inherit only the cost of a single object, never the cost of a list's items.
 * @param type - Resolved output type.
 * @param extensions - Merged field and resolver extensions.
 * @returns Extensions for the executable field.
 */
export function getFieldExtensions(
  type: GraphQLOutputType,
  extensions?: Record<string, unknown>,
) {
  const output = getNullableType(type);
  if (extensions?.complexity !== undefined || !isObjectType(output)) {
    return extensions;
  }
  const { complexity } = output.extensions;
  return complexity === undefined ? extensions : { ...extensions, complexity };
}
