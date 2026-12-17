import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  defaultFieldResolver,
  type GraphQLFieldConfig,
  type GraphQLSchema,
} from "graphql";
import { isPromise } from "graphql/jsutils/isPromise.js";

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
 * @param exceptionFilter - Maps field execution errors to GraphQL errors.
 * @returns The executable schema with argument preparation.
 */
export function prepareQuerySchema(
  schema: GraphQLSchema,
  exceptionFilter: GraphQLExceptionFilter,
): GraphQLSchema {
  const rethrow = (error: unknown): never => {
    throw exceptionFilter.transform(error as Error);
  };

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
    return {
      ...field,
      resolve(source, args, context, info) {
        const hooks = SUBSCRIPTION_EXECUTION_HOOKS.get(context as object);
        // Keep synchronous property access synchronous. Field middleware wraps
        // Nest's callback, so its own errors also need the GraphQL filter here.
        if (!hooks && !prepare) {
          try {
            const result: unknown = resolve(source, args, context, info);
            return isPromise(result) ? result.then(undefined, rethrow) : result;
          } catch (error) {
            return rethrow(error);
          }
        }

        const execute = async () => {
          if (hooks && subscriptionRoot && !info.path.prev) {
            await hooks.onEvent(info);
          }
          const complete = hooks?.onField(info, args);
          if (complete === false) {
            return null;
          }
          const expanded = prepare ? await prepare(args, info, field) : args;
          const reserve = FIELD_COST_RESERVATION_HANDLERS.get(info);
          if (reserve && (await reserve(expanded)) === false) {
            return null;
          }
          const result: unknown = await resolve(
            source,
            expanded,
            context,
            info,
          );
          complete?.(result);
          return result;
        };
        return execute().catch(rethrow);
      },
    };
  }

  return mapSchema(schema, {
    [MapperKind.OBJECT_FIELD]: (field) => prepareField(field),
    [MapperKind.SUBSCRIPTION_ROOT_FIELD]: (field) => prepareField(field, true),
  });
}
