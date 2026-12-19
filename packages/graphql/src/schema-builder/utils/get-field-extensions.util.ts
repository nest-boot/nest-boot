import { getNullableType, type GraphQLOutputType, isObjectType } from "graphql";

import type { PropertyMetadata } from "../interfaces/property-metadata.interface.js";
import { getTypeTarget } from "./get-type-target.util.js";

/**
 * Apply the static cost of a single object only when the field has no explicit cost.
 * @param type Resolved output type, including list and nullability wrappers.
 * @param field Merged field or operation metadata.
 * @returns Field extensions for the executable schema.
 */
export function getFieldExtensions(
  type: GraphQLOutputType,
  field: Pick<PropertyMetadata, "complexity" | "extensions">,
) {
  const extensions = { complexity: field.complexity, ...field.extensions };
  const output = getNullableType(type);
  if (extensions.complexity === undefined && isObjectType(output)) {
    const target = getTypeTarget(output);
    if (target && "complexity" in target) {
      const { complexity } = target;
      if (typeof complexity === "number" || typeof complexity === "function") {
        return { ...extensions, complexity };
      }
    }
  }
  return extensions;
}
