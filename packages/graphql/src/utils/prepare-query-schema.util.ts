import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  defaultFieldResolver,
  type GraphQLFieldConfig,
  type GraphQLSchema,
} from "graphql";

import { SUBSCRIPTION_EXECUTION_HOOKS } from "#engine/graphql/subscription-execution-hooks.js";

import {
  FIELD_COST_RESERVATION_HANDLERS,
  PREPARED_ARGS_EXTENSION,
} from "../graphql.constants.js";
import type { GraphQLExceptionFilter } from "../graphql.exception-filter.js";
import type { FieldArgsTransform } from "../types/field-args-transform.type.js";

/**
 * Runs subscription hooks and argument transforms before executing resolvers.
 * @param schema - Executable schema after application transforms.
 * @param exceptionFilter - Maps argument preparation and subscription resolver errors to GraphQL errors.
 * @returns The executable schema with argument preparation.
 */
export function prepareQuerySchema(
  schema: GraphQLSchema,
  exceptionFilter: GraphQLExceptionFilter,
): GraphQLSchema {
  /**
   * Composes argument preparation around the final resolver for a single field.
   * @param field - Field configuration from the active schema.
   * @param subscriptionRoot - Whether this field resolves subscription events.
   * @returns The field with event and argument handling applied where needed.
   */
  function prepareField(
    field: GraphQLFieldConfig<unknown, unknown>,
    subscriptionRoot = false,
  ): GraphQLFieldConfig<unknown, unknown> {
    const resolve = field.resolve ?? defaultFieldResolver;
    const prepare = field.extensions?.[PREPARED_ARGS_EXTENSION] as
      | FieldArgsTransform
      | undefined;
    if (!prepare && !subscriptionRoot) {
      return field;
    }
    return {
      ...field,
      async resolve(source, args, context, info) {
        let expanded: Record<string, unknown> = args;
        try {
          const hooks = SUBSCRIPTION_EXECUTION_HOOKS.get(context as object);
          if (subscriptionRoot && !info.path.prev) {
            await hooks?.onEvent(info);
          }
          if (prepare) {
            expanded = await prepare(args, info, field);
          }
          if (expanded !== args) {
            if (hooks && !(await hooks.onArgsPrepared(info, args, expanded))) {
              return null;
            }
            await FIELD_COST_RESERVATION_HANDLERS.get(info)?.(expanded);
          }
          // Subscription resolve callbacks run outside Nest's resolver pipeline.
          if (subscriptionRoot) {
            return await resolve(source, expanded, context, info);
          }
        } catch (error) {
          throw exceptionFilter.transform(error as Error);
        }
        return resolve(source, expanded, context, info);
      },
    };
  }
  return mapSchema(schema, {
    [MapperKind.OBJECT_FIELD]: (field) => prepareField(field),
    [MapperKind.SUBSCRIPTION_ROOT_FIELD]: (field) => prepareField(field, true),
  });
}
