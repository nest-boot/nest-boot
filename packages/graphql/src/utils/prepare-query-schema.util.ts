import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  defaultFieldResolver,
  type GraphQLFieldConfig,
  type GraphQLSchema,
  OperationTypeNode,
} from "graphql";

import {
  FIELD_COST_RESERVATION_HANDLERS,
  PREPARED_ARGS_EXTENSION,
  SUBSCRIPTION_COST_HANDLERS,
} from "../graphql.constants.js";
import type { GraphQLExceptionFilter } from "../graphql.exception-filter.js";
import type { FieldArgsTransform } from "../types/field-args-transform.type.js";

/**
 * Wraps final executable resolvers with registered argument preparation.
 * @param schema - Executable schema after application transforms.
 * @param exceptionFilter - Maps argument preparation errors to GraphQL errors.
 * @returns The executable schema with argument preparation.
 */
export function prepareQuerySchema(
  schema: GraphQLSchema,
  exceptionFilter: GraphQLExceptionFilter,
): GraphQLSchema {
  /**
   * Composes argument preparation around the final resolver for a single field.
   * @param field - Field configuration from the active schema.
   * @returns A new configuration when a transform applies, or the original field.
   */
  function prepareField(
    field: GraphQLFieldConfig<unknown, unknown>,
  ): GraphQLFieldConfig<unknown, unknown> {
    const resolve = field.resolve ?? defaultFieldResolver;
    const prepare = field.extensions?.[PREPARED_ARGS_EXTENSION] as
      | FieldArgsTransform
      | undefined;
    if (!prepare) {
      return field;
    }
    return {
      ...field,
      async resolve(source, args, context, info) {
        let expanded: Record<string, unknown> = args;
        try {
          expanded = await prepare(args, info, field);
          if (expanded !== args) {
            if (info.operation.operation === OperationTypeNode.SUBSCRIPTION) {
              await SUBSCRIPTION_COST_HANDLERS.get(context as object)?.(
                info,
                args,
                expanded,
              );
            } else {
              await FIELD_COST_RESERVATION_HANDLERS.get(info)?.(expanded);
            }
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
  });
}
