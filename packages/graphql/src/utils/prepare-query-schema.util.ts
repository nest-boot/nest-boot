import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  defaultFieldResolver,
  type GraphQLFieldConfig,
  type GraphQLSchema,
} from "graphql";

import {
  EXPANDED_ARGS_COST_RESERVATIONS,
  PREPARED_ARGS_EXTENSION,
} from "../graphql.constants.js";
import type { GraphQLExceptionFilter } from "../graphql.exception-filter.js";
import type { GraphQLQueryFieldFeature } from "../graphql-query-field-feature.js";

/**
 * Wraps final executable resolvers with registered argument preparation.
 * @param schema - Executable schema after application transforms.
 * @param features - Features registered in this container.
 * @param exceptionFilter - Maps argument preparation errors to GraphQL errors.
 * @returns The executable schema with argument preparation.
 */
export function prepareQuerySchema(
  schema: GraphQLSchema,
  features: GraphQLQueryFieldFeature[],
  exceptionFilter: GraphQLExceptionFilter,
): GraphQLSchema {
  if (!features.length) {
    return schema;
  }
  /**
   * Composes argument preparation around the final resolver for a single field.
   * @param field - Field configuration from the active schema.
   * @param name - Public field name.
   * @param parentType - Name of the declaring type.
   * @returns A new configuration when a transform applies, or the original field.
   */
  function prepareField(
    field: GraphQLFieldConfig<unknown, unknown>,
    name: string,
    parentType: string,
  ): GraphQLFieldConfig<unknown, unknown> {
    const resolve = field.resolve ?? defaultFieldResolver;
    const transforms = features.flatMap((feature) => {
      const prepare = feature.prepareArgs?.(field, name, parentType);
      return prepare ? [prepare] : [];
    });
    if (!transforms.length) {
      return field;
    }
    return {
      ...field,
      extensions: { ...field.extensions, [PREPARED_ARGS_EXTENSION]: true },
      async resolve(source, args, context, info) {
        let expanded: Record<string, unknown> = args;
        try {
          for (const prepare of transforms) {
            expanded = await prepare(expanded, info);
          }
          if (expanded !== args) {
            await EXPANDED_ARGS_COST_RESERVATIONS.get(info)?.(expanded);
          }
        } catch (error) {
          throw exceptionFilter.transform(error as Error);
        }
        return resolve(source, expanded, context, info);
      },
    };
  }
  return mapSchema(schema, {
    [MapperKind.OBJECT_FIELD]: prepareField,
    [MapperKind.MUTATION_ROOT_FIELD]: (field) => field,
    [MapperKind.SUBSCRIPTION_ROOT_FIELD]: (field) => field,
  });
}
