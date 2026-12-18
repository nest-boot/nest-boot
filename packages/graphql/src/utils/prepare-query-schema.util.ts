import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  defaultFieldResolver,
  type GraphQLFieldConfig,
  type GraphQLFieldResolver,
  type GraphQLSchema,
  OperationTypeNode,
} from "graphql";

import { SUBSCRIPTION_EXECUTIONS } from "#engine/graphql/subscription-execution-hooks.js";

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
  const hasSubscriptions = !!schema.getSubscriptionType();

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
    if (!prepare && !hasSubscriptions) {
      return field;
    }
    const execute: GraphQLFieldResolver<unknown, unknown> = async (
      source,
      args,
      context,
      info,
    ) => {
      try {
        const subscription = SUBSCRIPTION_EXECUTIONS.get(context as object);
        if (subscription?.cancelled) {
          return null;
        }
        const hooks = subscription?.hooks;
        if (hooks && subscriptionRoot && !info.path.prev) {
          await hooks.onEvent(info);
          if (subscription?.cancelled) {
            return null;
          }
        }
        const complete = hooks?.onField(info, args);
        if (complete === false) {
          return null;
        }
        const expanded = prepare ? await prepare(args, info, field) : args;
        if (prepare && subscription?.cancelled) {
          return null;
        }
        const reserve = FIELD_COST_RESERVATION_HANDLERS.get(info);
        if (
          reserve &&
          ((await reserve(expanded)) === false || subscription?.cancelled)
        ) {
          return null;
        }
        const result: unknown = await resolve(source, expanded, context, info);
        complete?.(result);
        return result;
      } catch (error) {
        throw exceptionFilter.transform(error as Error);
      }
    };
    if (prepare || subscriptionRoot) {
      return { ...field, resolve: execute };
    }
    // Only subscription events need field hooks outside Apollo's execution pipeline.
    return {
      ...field,
      resolve(source, args, context, info) {
        return info.operation.operation === OperationTypeNode.SUBSCRIPTION
          ? execute(source, args, context, info)
          : resolve(source, args, context, info);
      },
    };
  }

  return mapSchema(schema, {
    [MapperKind.OBJECT_FIELD]: (field) => prepareField(field),
    [MapperKind.SUBSCRIPTION_ROOT_FIELD]: (field) => prepareField(field, true),
  });
}
