import type { Response } from "express";
import { GraphQLError, Kind, NoSchemaIntrospectionCustomRule } from "graphql";
import { isAsyncIterable } from "graphql-yoga";

import { EXECUTIONS } from "../execution-hooks.js";
import type { GraphQLModuleOptions } from "../interfaces/graphql-module-options.interface.js";
import type { ResolverDecoratorHost } from "../resolver-decorator-host.js";
import type { GraphQLPlugin } from "../types/graphql-plugin.type.js";
import { limitSelections } from "./limit-selections.util.js";
import { toGraphQLRequestError } from "./to-graphql-request-error.util.js";

/**
 * Bind Nest context and lifecycle hooks to one Yoga operation.
 * @param options - Resolved module configuration.
 * @param host - Application instrumentation.
 * @returns Yoga lifecycle plugin.
 */
export function operationPlugin(
  options: GraphQLModuleOptions,
  host: ResolverDecoratorHost,
): GraphQLPlugin {
  const end = new WeakMap<
    Request,
    (errors?: readonly GraphQLError[]) => void
  >();
  const limit = options.maxRecursiveSelections;
  const rule = typeof limit === "number" ? limitSelections(limit) : undefined;
  const subscriptions = new Set<Response>();
  return {
    onDispose() {
      for (const response of subscriptions) {
        response.end();
      }
    },
    onValidate({ addValidationRule }) {
      if (!options.introspection) {
        addValidationRule(NoSchemaIntrospectionCustomRule);
      }
      if (rule) {
        addValidationRule(rule);
      }
    },
    async onParams({ request, params, context }) {
      if (!host.hasRequestHooks()) {
        return;
      }
      const input = {
        query: params.query,
        operationName: params.operationName,
        variables: params.variables,
        context,
      };
      const state: unknown = await host.onRequestStart(input);
      const finish = (errors?: readonly GraphQLError[]) => {
        if (end.delete(request)) {
          void host.onRequestEnd({ ...input, state, errors });
        }
      };
      end.set(request, finish);
      if (context.res.destroyed) {
        finish();
      } else {
        context.res.once("close", finish);
      }
    },
    onSubscribe({ context }) {
      const settle = (failed: boolean) => {
        const execution = EXECUTIONS.get(context);
        if (!execution?.root) {
          return;
        }
        execution.root = undefined;
        return execution.hooks?.onEventEnd?.(failed);
      };
      const cancel = () => {
        subscriptions.delete(context.res);
        const execution = EXECUTIONS.get(context);
        if (execution) {
          execution.cancelled = true;
          void execution.close?.();
        }
        void settle(true);
      };
      subscriptions.add(context.res);
      EXECUTIONS.set(context, {});
      context.res.once("close", cancel);
      if (context.res.destroyed) {
        cancel();
      }
      return {
        onSubscribeResult() {
          return {
            async onNext({ result, setResult }) {
              const extensions = await settle(!!result.errors?.length);
              if (extensions) {
                setResult({
                  ...result,
                  extensions: { ...result.extensions, ...extensions },
                });
              }
            },
          };
        },
        onSubscribeError({ error }) {
          end.get(context.request)?.([
            toGraphQLRequestError(
              error instanceof GraphQLError ? (error.cause ?? error) : error,
              options.debug,
            ),
          ]);
        },
      };
    },
    onResultProcess({ request, result }) {
      if (!isAsyncIterable(result) && !Array.isArray(result)) {
        for (const error of result.errors ?? []) {
          if (error.nodes?.[0]?.kind === Kind.VARIABLE_DEFINITION) {
            error.extensions.code ??= "BAD_USER_INPUT";
          }
        }
        end.get(request)?.(result.errors);
      }
    },
  };
}
