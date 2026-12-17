import {
  type ApolloServer,
  type ApolloServerPlugin,
  HeaderMap,
  type HTTPGraphQLRequest,
} from "@apollo/server";
import type { Request, Response } from "express";
import { type ExecutionResult, GraphQLError, subscribe } from "graphql";
import { mapAsyncIterator } from "graphql/execution/mapAsyncIterator.js";
import { createHandler } from "graphql-sse/lib/use/express";
import type { GraphQLModuleOptions } from "../../graphql/interfaces/graphql-module-options.interface.js";
import { SUBSCRIPTION_EXECUTION_HOOKS } from "../../graphql/subscription-execution-hooks.js";

/** Carries the accepted stream from Apollo to the SSE handler. */
class SubscriptionRequest implements HTTPGraphQLRequest {
  readonly method = "POST";
  readonly headers = new HeaderMap();
  readonly search: string;
  readonly body: unknown;
  stream?: AsyncGenerator<ExecutionResult, void, void>;

  constructor(req: Request) {
    const query = req.url.indexOf("?");
    this.search = query === -1 ? "" : req.url.slice(query);
    this.body = req.body;
    for (const [key, value] of Object.entries(req.headers)) {
      if (value !== undefined)
        this.headers.set(key, Array.isArray(value) ? value.join(", ") : value);
    }
  }
}

// Run Apollo validation and didResolveOperation hooks (including cost limits)
// before handing the operation to subscribe(). Normal execution would call
// resolve() without invoking the subscription handler or its Nest guards.
export const subscriptionPlugin: ApolloServerPlugin = {
  async requestDidStart() {
    return {
      didResolveOperation({ request, operation }) {
        // Throw synchronously before Apollo starts the remaining operation hooks.
        const sse = request.http instanceof SubscriptionRequest;
        if (sse !== (operation?.operation === "subscription")) {
          throw new GraphQLError(
            sse
              ? "Only subscriptions can use text/event-stream."
              : "Subscriptions require POST with Accept: text/event-stream.",
            { extensions: { code: "BAD_REQUEST", http: { status: 400 } } },
          );
        }
        return Promise.resolve();
      },
      async responseForOperation({ request, document, schema, contextValue }) {
        const http = request.http;
        if (!(http instanceof SubscriptionRequest)) return null;
        // Resolve guards and arguments before Apollo runs its response hooks.
        const result = await subscribe({
          schema,
          document,
          contextValue,
          operationName: request.operationName,
          variableValues: request.variables,
        });
        const streaming = Symbol.asyncIterator in result;
        if (streaming) {
          const hooks = SUBSCRIPTION_EXECUTION_HOOKS.get(contextValue);
          http.stream = hooks
            ? mapAsyncIterator(result, (event) => ({
                ...event,
                extensions: { ...event.extensions, ...hooks.extensions() },
              }))
            : result;
        }
        return {
          http: { headers: new HeaderMap() },
          body: { kind: "single", singleResult: streaming ? {} : result },
        };
      },
    };
  },
};

export function createSubscriptionHandler(
  server: ApolloServer,
  options: GraphQLModuleOptions,
  streams: Set<Response>,
) {
  const closed = new Error("Subscription response closed");
  const handle = createHandler({
    // Each subscription uses its own authenticated HTTP request.
    authenticate: () => null,
    async onSubscribe({ raw: req, context: { res } }, params) {
      const http = new SubscriptionRequest(req);
      const contextValue = await options.context({ req, res });
      try {
        const { body } = await server.executeOperation(
          { ...params, http },
          { contextValue },
        );
        // Shutdown or disconnect can race an asynchronous subscription resolver.
        if (res.writableEnded || res.destroyed) throw closed;
        if (body.kind === "single" && body.singleResult.errors) {
          return body.singleResult as ExecutionResult;
        }
        if (!http.stream) {
          return {
            errors: [new GraphQLError("Subscription was not accepted.")],
          };
        }
        const stream = http.stream;
        http.stream = undefined;
        return stream;
      } finally {
        // A response hook may reject after subscribe() opened the source.
        await http.stream?.return();
      }
    },
    onNext(_ctx, _req, result) {
      if (!result.errors || !options.formatError) return;
      return {
        ...result,
        errors: result.errors.map((error) =>
          error instanceof GraphQLError
            ? (options.formatError(error.toJSON(), error) as GraphQLError)
            : error,
        ),
      };
    },
  });
  return async (req: Request, res: Response) => {
    if (!req.is("application/json")) {
      res.sendStatus(415);
      return;
    }
    streams.add(res);
    res.once("close", () => streams.delete(res));
    try {
      await handle(req, res);
    } catch (error) {
      if (error !== closed) throw error;
    }
  };
}
