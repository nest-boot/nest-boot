import { MapperKind, mapSchema } from "@graphql-tools/utils";
import type { GraphQLSchema } from "graphql";

import { RETURN_TYPE_FOR_COMPLEXITY } from "../constants/field-complexity-defaults.constants.js";
import type { GraphQLQueryFieldFeature } from "../graphql-query-field-feature.js";
import { withDefaultFieldComplexity } from "./with-default-field-complexity.util.js";

/**
 * Configures field arguments and complexity on a new schema.
 * @param schema - Code-first or executable schema.
 * @param features - Features registered in this container.
 * @returns The schema with configured fields.
 */
export function configureQuerySchema(
  schema: GraphQLSchema,
  features: GraphQLQueryFieldFeature[],
): GraphQLSchema {
  return mapSchema(schema, {
    [MapperKind.INPUT_OBJECT_FIELD]: withDefaultFieldComplexity,
    [MapperKind.MUTATION_ROOT_FIELD]: withDefaultFieldComplexity,
    [MapperKind.SUBSCRIPTION_ROOT_FIELD]: withDefaultFieldComplexity,
    [MapperKind.COMPOSITE_FIELD]: (original, name, parentType) => {
      let field = original;
      const target = original.extensions?.[RETURN_TYPE_FOR_COMPLEXITY];
      if (features.length && typeof target === "function") {
        const returnType: unknown = target();
        for (const feature of features) {
          field =
            feature.configure(field, name, returnType, parentType) ?? field;
        }
      }
      return withDefaultFieldComplexity(field);
    },
  });
}
