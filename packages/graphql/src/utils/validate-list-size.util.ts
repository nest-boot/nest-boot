import {
  getNullableType,
  type GraphQLFieldConfig,
  isListType,
  isObjectType,
} from "graphql";

import type { ListSize } from "../interfaces/list-size.interface.js";

/**
 * Check list ownership once on the executable schema, after application transforms.
 * @param field A field whose resolver may materialize lists on the result.
 */
export function validateListSize(field: GraphQLFieldConfig<unknown, unknown>) {
  const size = field.extensions?.listSize as ListSize | undefined;
  if (!size?.sizedFields?.length) {
    return;
  }
  const type = getNullableType(field.type);
  if (!isObjectType(type)) {
    throw new Error(
      `sizedFields requires an object result, received ${String(type)}.`,
    );
  }
  for (const name of size.sizedFields) {
    const list = type.getFields()[name];
    if (!list || !isListType(getNullableType(list.type))) {
      throw new Error(
        `${type.name}.${name} must be a list field to appear in sizedFields.`,
      );
    }
    if (list.extensions.listSize) {
      throw new Error(
        `${type.name}.${name} already declares listSize. Remove it from the parent's sizedFields or remove its listSize.`,
      );
    }
  }
}
