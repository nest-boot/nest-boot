import { MapperKind, mapSchema } from "@graphql-tools/utils";
import type { GraphQLSchema } from "graphql";

import { withDefaultFieldComplexity } from "./with-default-field-complexity.util.js";

/**
 * Applies default field complexity on a new schema.
 * @param schema - Code-first or executable schema.
 * @returns The schema with configured fields.
 */
export function configureQuerySchema(schema: GraphQLSchema): GraphQLSchema {
  return mapSchema(schema, {
    [MapperKind.INPUT_OBJECT_FIELD]: withDefaultFieldComplexity,
    [MapperKind.COMPOSITE_FIELD]: withDefaultFieldComplexity,
  });
}
