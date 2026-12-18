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
  const reject = (message: string) => {
    throw new GraphQLError(message, {
      extensions: { code: "BAD_REQUEST", http: { status: 400 } },
    });
  };
  return {
    onValidate({ addValidationRule }) {
      if (!options.introspection) {
        addValidationRule(NoSchemaIntrospectionCustomRule);
      }
      if (rule) {
        addValidationRule(rule);
      }
    },
    async onParams({ request, params, context }) {
      const { req, res } = context;
      // GraphiQL page loads bypass this hook. Cross-origin GET operations require a preflight.
      if (
        req.method === "GET" &&
        !/^application\/json(?:;|$)/i.test(req.headers["content-type"] ?? "") &&
        !req.headers["graphql-require-preflight"]
      ) {
        reject(
          "GET operations require Content-Type: application/json or GraphQL-Require-Preflight.",
        );
      }
      const extra =
        typeof options.context === "function"
          ? await options.context({ req, res })
          : options.context;
      Object.assign(context, extra, { req, res, request });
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
      if (res.destroyed) {
        finish();
        return;
      }
      res.once("close", () => {
        finish();
      });
    },
    onExecute({ context }) {
      if (context.req.headers.accept === "text/event-stream") {
        reject("Only subscriptions can use text/event-stream.");
      }
    },
    onSubscribe({ context }) {
      if (context.req.headers.accept !== "text/event-stream") {
        reject("Subscriptions require POST with Accept: text/event-stream.");
      }
      const settle = (failed: boolean) => {
        const execution = EXECUTIONS.get(context);
        if (!execution?.root) {
          return;
        }
        execution.root = undefined;
        return execution.hooks?.onEventEnd?.(failed);
      };
      const cancel = () => {
        const execution = EXECUTIONS.get(context);
        if (execution) {
          execution.cancelled = true;
          void execution.close?.();
        }
        void settle(true);
      };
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
        // Preserve HTTP 400 for invalid documents negotiated as application/json.
        for (const error of result.errors ?? []) {
          const http = error.extensions.http;
          if (http?.status === 400 && http.spec) {
            http.spec = false;
          }
          if (error.nodes?.[0]?.kind === Kind.VARIABLE_DEFINITION) {
            error.extensions.code ??= "BAD_USER_INPUT";
          }
        }
        end.get(request)?.(result.errors);
      }
    },
    onResponse(payload) {
      const { response, fetchAPI } = payload;
      // graphql-sse clients treat a non-2xx handshake as a network failure and retry it.
      if (
        !response.ok &&
        response.headers.get("content-type")?.startsWith("text/event-stream")
      ) {
        payload.setResponse(
          new fetchAPI.Response(response.body, { headers: response.headers }),
        );
      }
    },
  };
}
