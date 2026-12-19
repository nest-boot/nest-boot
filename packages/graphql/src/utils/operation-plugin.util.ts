import type { Response } from "express";
import { Kind, NoSchemaIntrospectionCustomRule } from "graphql";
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
