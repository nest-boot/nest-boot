import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  defaultFieldResolver,
  type GraphQLFieldConfig,
  type GraphQLSchema,
} from "graphql";

import { RETURN_TYPE_FOR_COMPLEXITY } from "../constants/field-complexity-defaults.constants.js";
import {
  EXPANDED_ARGS_COST_RESERVATIONS,
  PREPARED_ARGS_EXTENSION,
} from "../graphql.constants.js";
import type { GraphQLExceptionFilter } from "../graphql.exception-filter.js";
import type { GraphQLQueryFieldFeature } from "../graphql-query-field-feature.js";
import type { GraphQLModuleOptions } from "../types/graphql-module-options.type.js";
import { withDefaultFieldComplexity } from "./with-default-field-complexity.util.js";

/**
 * Builds a new schema with registered arguments, complexity defaults and argument preparation.
 * @param schema - Nest's code-first or executable schema.
 * @param features - Features registered in this container.
 * @param exceptionFilter - Maps preparation and reservation errors to GraphQL errors.
 * @param transform - Optional application transform, run before wrapping its final resolvers.
 * @returns The transformed schema, leaving the input fields and resolvers untouched.
 */
export async function transformQuerySchema(
  schema: GraphQLSchema,
  features: GraphQLQueryFieldFeature[],
  exceptionFilter: GraphQLExceptionFilter,
  transform?: GraphQLModuleOptions["transformSchema"],
): Promise<GraphQLSchema> {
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
  const configured = mapSchema(schema, {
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
      field = withDefaultFieldComplexity(field);
      return transform || !features.length
        ? field
        : prepareField(field, name, parentType);
    },
  });
  if (!transform) {
    return configured;
  }
  const result = (await transform(configured)) ?? configured;
  return features.length
    ? mapSchema(result, {
        [MapperKind.OBJECT_FIELD]: prepareField,
        [MapperKind.MUTATION_ROOT_FIELD]: (field) => field,
        [MapperKind.SUBSCRIPTION_ROOT_FIELD]: (field) => field,
      })
    : result;
}
