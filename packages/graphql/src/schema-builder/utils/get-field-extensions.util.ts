import { getNullableType, type GraphQLOutputType, isObjectType } from "graphql";

import type { PropertyMetadata } from "../interfaces/property-metadata.interface.js";

/**
 * Inherit the cost of a single object only when the field has no explicit cost.
 * @param type Resolved output type, including list and nullability wrappers.
 * @param field Merged field or operation metadata.
 * @returns Field extensions for the executable schema.
 */
export function getFieldExtensions(
  type: GraphQLOutputType,
  field: Pick<PropertyMetadata, "complexity" | "extensions">,
) {
  const output = getNullableType(type);
  const complexity =
    field.complexity ??
    field.extensions?.complexity ??
    (isObjectType(output) ? output.extensions.complexity : undefined);
  return complexity === undefined
    ? field.extensions
    : { ...field.extensions, complexity };
}
