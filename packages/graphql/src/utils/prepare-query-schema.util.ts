import { isPromise, MapperKind, mapSchema } from "@graphql-tools/utils";
import type {
  GraphQLError,
  GraphQLFieldConfig,
  GraphQLFieldResolver,
  GraphQLSchema,
} from "graphql";
import { defaultFieldResolver } from "graphql";

import { EXECUTIONS } from "../execution-hooks.js";
import { PREPARED_ARGS_EXTENSION } from "../graphql.constants.js";
import { cloneFieldArguments } from "../schema-builder/utils/clone-field-arguments.util.js";
import type { FieldArgsTransform } from "../types/field-args-transform.type.js";
import { toGraphQLError } from "./to-graphql-error.util.js";
import { toGraphQLRequestError } from "./to-graphql-request-error.util.js";
import { validateListSize } from "./validate-list-size.util.js";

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
    validateListSize(field);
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

    const execute = withErrors(async (source, args, context, info) => {
      const execution = EXECUTIONS.get(context as object);
      if (execution?.closed) {
        return null;
      }
      const hooks = execution?.hooks;
      if (
        execution &&
        subscriptionRoot &&
        (hooks?.onEvent || execution.prepareEvent)
      ) {
        execution.root = info.path;
        if (hooks?.onEvent) {
          await hooks.onEvent(info);
        }
        if (!execution.closed && execution.prepareEvent) {
          await execution.prepareEvent(info.variableValues);
        }
        if (execution?.closed) {
          return null;
        }
      }
      // Yoga shares helpers between events. A late child retains its original root path.
      if (hooks?.onEvent || execution?.prepareEvent) {
        let root = info.path;
        while (root.prev) {
          root = root.prev;
        }
        if (root !== execution?.root) {
          return null;
        }
      }
      const invocation = hooks?.onField(info);
      if (invocation === false) {
        return null;
      }
      const expanded =
        execution?.fields?.getPrepared(info) ??
        (prepare ? await prepare(args, info, field) : args);
      if (
        prepare &&
        (EXECUTIONS.get(context as object)?.closed ||
          info.getAbortSignal()?.aborted)
      ) {
        return null;
      }
      const result: unknown = await resolve(source, expanded, context, info);
      invocation?.complete(result, expanded);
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
    const ordinary = withErrors(resolve);
    return {
      ...field,
      resolve(source, args, context, info) {
        return EXECUTIONS.has(context as object)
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
