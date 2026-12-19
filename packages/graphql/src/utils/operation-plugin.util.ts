import type { Response } from "express";
import { GraphQLError, Kind, NoSchemaIntrospectionCustomRule } from "graphql";
import { isAsyncIterable } from "graphql-yoga";

import { EXECUTIONS } from "../execution-hooks.js";
import type { GraphQLModuleOptions } from "../interfaces/graphql-module-options.interface.js";
import type { GraphQLPlugin } from "../types/graphql-plugin.type.js";
import { limitSelections } from "./limit-selections.util.js";

/**
 * Apply validation rules and manage active subscriptions for one Yoga server.
 * @param options - Resolved module configuration.
 * @returns Yoga lifecycle plugin.
 */
export function operationPlugin(options: GraphQLModuleOptions): GraphQLPlugin {
  const limit = options.maxRecursiveSelections;
  const rule = typeof limit === "number" ? limitSelections(limit) : undefined;
  const subscriptions = new Set<Response>();
  let disposed = false;
  return {
    onDispose() {
      disposed = true;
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
    onExecute({ context }) {
      // A non-null failure can finish the operation before sibling fields resolve.
      const finish = () => {
        EXECUTIONS.set(context, { closed: true });
      };
      return {
        onExecuteDone({ result }) {
          if (isAsyncIterable(result)) {
            return { onEnd: finish };
          }
          finish();
        },
      };
    },
    onSubscribe({ context }) {
      if (disposed) {
        throw new GraphQLError("Service Unavailable", {
          extensions: { code: "SERVICE_UNAVAILABLE", http: { status: 503 } },
        });
      }
      const cancel = () => {
        subscriptions.delete(context.res);
        const execution = EXECUTIONS.get(context);
        if (execution) {
          execution.closed = true;
          void execution.close?.();
        }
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
            onNext() {
              const execution = EXECUTIONS.get(context);
              if (execution) {
                execution.root = undefined;
              }
            },
          };
        },
      };
    },
    onResultProcess({ result }) {
      if (!isAsyncIterable(result) && !Array.isArray(result)) {
        for (const error of result.errors ?? []) {
          if (error.nodes?.[0]?.kind === Kind.VARIABLE_DEFINITION) {
            error.extensions.code ??= "BAD_USER_INPUT";
          }
        }
      }
    },
  };
}
