import {
  getNullableType,
  type GraphQLFieldConfigArgumentMap,
  type GraphQLOutputType,
  isObjectType,
} from "graphql";

import type { fieldCostDefaults } from "../../utils/field-cost-defaults.util.js";
import type { PropertyMetadata } from "../interfaces/property-metadata.interface.js";

type Defaults = Parameters<typeof fieldCostDefaults>[0];

/**
 * @param type Resolved field output type.
 * @param field Merged field or operation metadata.
 * @param args Argument definitions for this field.
 * @returns Field options take precedence over generated and static type defaults.
 */
export function getFieldExtensions(
  type: GraphQLOutputType,
  field: Pick<
    PropertyMetadata,
    "cost" | "listSize" | "extensions" | "schemaName"
  > & { name?: string },
  args: GraphQLFieldConfigArgumentMap,
) {
  const output = getNullableType(type);
  const extensions = isObjectType(output) ? output.extensions : undefined;
  const defaults = (
    extensions?.nestBootFieldCostDefaults as Defaults | undefined
  )?.(args);
  const size = field.listSize ?? defaults?.listSize;
  return {
    ...field.extensions,
    nestBootPropertyName:
      field.name !== field.schemaName ? field.name : undefined,
    cost: field.cost ?? defaults?.cost ?? extensions?.cost,
    listSize: size?.sizedFields
      ? { ...size, sizedFields: [...new Set(size.sizedFields)] }
      : size,
  };
}
