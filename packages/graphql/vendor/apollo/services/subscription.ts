import {
  type ApolloServer,
  type ApolloServerPlugin,
  type BaseContext,
  type GraphQLRequestContext,
  HeaderMap,
  type HTTPGraphQLRequest,
} from "@apollo/server";
import type { Request, Response } from "express";
import { type ExecutionResult, GraphQLError, subscribe } from "graphql";
import { createHandler } from "graphql-sse/lib/use/express";
import type { GraphQLModuleOptions } from "../../graphql/interfaces/graphql-module-options.interface.js";
import { SUBSCRIPTION_EXECUTIONS } from "../../graphql/subscription-execution-hooks.js";

/** Carries the accepted stream from Apollo to the SSE handler. */
export class SubscriptionRequest implements HTTPGraphQLRequest {
  readonly method = "POST";
  readonly headers = new HeaderMap();
  readonly search: string;
  readonly body: unknown;
  stream?: AsyncIterableIterator<ExecutionResult>;
  onEnd?: (errors?: readonly GraphQLError[]) => void;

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

// Reject a mismatched transport before any application operation hooks run.
export const subscriptionTransportPlugin: ApolloServerPlugin = {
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
    };
  },
};

// Apollo stops at the first response. Allow application plugins to respond before
// opening the source, but never fall through to ordinary query execution.
export function createSubscriptionPlugin(
  transformError: (error: Error) => GraphQLError,
): ApolloServerPlugin {
  return {
    async requestDidStart() {
      return {
        async responseForOperation({
          request,
          document,
          schema,
          contextValue,
          logger,
        }) {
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
            http.stream = subscriptionResults(
              result,
              transformError,
              logger,
              contextValue,
              http,
            );
          }
          return {
            http: { headers: new HeaderMap() },
            body: { kind: "single", singleResult: streaming ? {} : result },
          };
        },
      };
    },
  };
}

// Forward cancellation immediately, even when next() is waiting for a source event.
// A rejected next() must end with a GraphQL error and an SSE complete frame.
function subscriptionResults(
  source: AsyncGenerator<ExecutionResult, void, void>,
  transformError: (error: Error) => GraphQLError,
  logger: GraphQLRequestContext<BaseContext>["logger"],
  context: BaseContext,
  http: SubscriptionRequest,
): AsyncIterableIterator<ExecutionResult> {
  const execution = SUBSCRIPTION_EXECUTIONS.get(context) ?? {};
  SUBSCRIPTION_EXECUTIONS.set(context, execution);
  const { hooks } = execution;
  const finish = (errors?: readonly GraphQLError[]) => {
    const onEnd = http.onEnd;
    http.onEnd = undefined;
    try {
      onEnd?.(errors);
    } catch (error) {
      logger.error(`The "request end" hook failed: ${String(error)}`);
    }
  };
  let failed = false;
  return {
    async next() {
      if (failed) return { done: true, value: undefined };
      try {
        const event = await source.next();
        if (event.done === true) {
          finish();
          return event;
        }
        if (!hooks) return event;
        const extensions = await hooks.onEventEnd(
          execution.cancelled || !!event.value.errors?.length,
        );
        return {
          done: false,
          value: {
            ...event.value,
            extensions: { ...event.value.extensions, ...extensions },
          },
        };
      } catch (error) {
        failed = true;
        const errors = [transformError(error as Error)];
        finish(errors);
        return { done: false, value: { errors } };
      }
    },
    async return() {
      execution.cancelled = true;
      finish();
      // graphql-sse does not await cancellation from the response close listener.
      try {
        return await source.return();
      } catch (error) {
        logger.error(`Subscription cleanup failed: ${String(error)}`);
        return { done: true, value: undefined };
      }
    },
    throw: source.throw.bind(source),
    [Symbol.asyncIterator]() {
      return this;
    },
  };
}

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
      let contextValue: BaseContext;
      try {
        contextValue = await options.context({ req, res });
      } catch (error) {
        if (error instanceof GraphQLError) return { errors: [error] };
        throw error;
      }
      try {
        const { body } = await server.executeOperation(
          { ...params, http },
          { contextValue },
        );
        // Shutdown or disconnect can race an asynchronous subscription resolver.
        if (res.writableEnded || res.destroyed) throw closed;
        if (
          body.kind === "single" &&
          (body.singleResult.errors || !http.stream)
        ) {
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
        errors: result.errors.map((error) => {
          if (!(error instanceof GraphQLError)) return error;
          // Transport metadata such as response headers does not belong in an event.
          const formatted = error.toJSON();
          const { http, ...extensions } = formatted.extensions ?? {};
          return options.formatError(
            http ? { ...formatted, extensions } : formatted,
            error,
          ) as GraphQLError;
        }),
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
