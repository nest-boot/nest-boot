import { isPromise, MapperKind, mapSchema } from "@graphql-tools/utils";
import type {
  GraphQLError,
  GraphQLFieldConfig,
  GraphQLFieldResolver,
  GraphQLSchema,
} from "graphql";
import { defaultFieldResolver, OperationTypeNode } from "graphql";

import {
  PREPARED_ARGS_EXTENSION,
  PREPARED_FIELD_ARGS,
} from "../graphql.constants.js";
import { cloneFieldArguments } from "../schema-builder/utils/clone-field-arguments.util.js";
import { SUBSCRIPTION_EXECUTIONS } from "../subscription-execution-hooks.js";
import type { FieldArgsTransform } from "../types/field-args-transform.type.js";
import { toGraphQLError } from "./to-graphql-error.util.js";
import { toGraphQLRequestError } from "./to-graphql-request-error.util.js";

type Resolver = GraphQLFieldResolver<unknown, unknown>;

/**
 * Adds error mapping, argument preparation and subscription hooks to the schema.
 * @param schema - Executable schema after application transforms.
 * @param debug - Whether to include internal error details.
 * @param fieldResolver - Application fallback for fields without an explicit resolver.
 * @param resolverErrors - Application errors to distinguish from serialization failures.
 * @returns The executable schema with argument preparation.
 */
export function prepareQuerySchema(
  schema: GraphQLSchema,
  debug = true,
  fieldResolver: Resolver = defaultFieldResolver,
  resolverErrors?: WeakSet<GraphQLError>,
): GraphQLSchema {
  const hasSubscriptions = !!schema.getSubscriptionType();

  // Nest applies application filters inside the resolver before errors reach here.
  const fail = (error: unknown): never => {
    const exposed = toGraphQLError(error, debug);
    resolverErrors?.add(exposed);
    throw exposed;
  };
  // A Nest exception filter can also return an error as its result.
  const completed = (result: unknown) =>
    result instanceof Error ? fail(result) : result;
  const withErrors =
    (resolver: Resolver): Resolver =>
    (...args) => {
      let result: unknown;
      try {
        result = resolver(...args);
      } catch (error) {
        return fail(error);
      }
      // Keep plain fields synchronous, including Nest's fast field resolvers.
      return isPromise(result)
        ? Promise.resolve(result).then(completed, fail)
        : completed(result);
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
    const prepare = field.extensions?.[PREPARED_ARGS_EXTENSION] as
      | FieldArgsTransform
      | undefined;
    // graphql-js shares variables across aliases and rows. Give the resolver a
    // private copy without changing the arguments used for cost settlement.
    const definitions = field.args ?? {};
    const isolateArgs = (handler: Resolver): Resolver =>
      prepare || Object.keys(definitions).length
        ? (source, args, context, info) =>
            handler(
              source,
              cloneFieldArguments(args, definitions),
              context,
              info,
            )
        : handler;
    const resolve = isolateArgs(field.resolve ?? fieldResolver);
    if (!prepare && !hasSubscriptions) {
      return { ...field, resolve: withErrors(resolve) };
    }
    const execute = withErrors(async (source, args, context, info) => {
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
      const expanded =
        PREPARED_FIELD_ARGS.get(info) ??
        (prepare ? await prepare(args, info, field) : args);
      if (prepare && subscription?.cancelled) {
        return null;
      }
      const result: unknown = await resolve(source, expanded, context, info);
      complete?.(result);
      return result;
    });
    const prepared = { ...field, resolve: execute };
    if (subscriptionRoot && field.subscribe) {
      prepared.subscribe = withErrors(isolateArgs(field.subscribe));
    }
    if (prepare) {
      return {
        ...prepared,
        extensions: {
          ...field.extensions,
          [PREPARED_ARGS_EXTENSION]: async (
            args: Record<string, unknown>,
            info: Parameters<FieldArgsTransform>[1],
          ) => {
            try {
              return await prepare(args, info, field);
            } catch (error) {
              throw toGraphQLRequestError(error, debug, info.fieldNodes);
            }
          },
        },
      };
    }
    if (subscriptionRoot) {
      return prepared;
    }
    // Only subscription events need field hooks outside Apollo's execution pipeline.
    const ordinary = withErrors(resolve);
    return {
      ...field,
      resolve(source, args, context, info) {
        return info.operation.operation === OperationTypeNode.SUBSCRIPTION
          ? execute(source, args, context, info)
          : ordinary(source, args, context, info);
      },
    };
  }

  return mapSchema(schema, {
    [MapperKind.OBJECT_FIELD]: (field) => prepareField(field),
    [MapperKind.SUBSCRIPTION_ROOT_FIELD]: (field) => prepareField(field, true),
  });
}
