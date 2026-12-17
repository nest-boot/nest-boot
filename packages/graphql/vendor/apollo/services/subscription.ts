import {
  type ApolloServer,
  type ApolloServerPlugin,
  HeaderMap,
  type HTTPGraphQLRequest,
} from "@apollo/server";
import type { Request, Response } from "express";
import { type ExecutionResult, GraphQLError, subscribe } from "graphql";
import { createHandler } from "graphql-sse/lib/use/express";
import type { GraphQLModuleOptions } from "../../graphql/interfaces/graphql-module-options.interface.js";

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
      async responseForOperation({
        request,
        operation,
        document,
        schema,
        contextValue,
      }) {
        const http = request.http;
        if (http instanceof SubscriptionRequest) {
          if (operation?.operation !== "subscription") {
            return invalidRequest(
              "Only subscriptions can use text/event-stream.",
            );
          }
          // Resolve guards and arguments before Apollo runs its response hooks.
          const result = await subscribe({
            schema,
            document,
            contextValue,
            operationName: request.operationName,
            variableValues: request.variables,
          });
          const streaming = Symbol.asyncIterator in result;
          if (streaming) http.stream = result;
          return {
            http: { headers: new HeaderMap() },
            body: { kind: "single", singleResult: streaming ? {} : result },
          };
        }
        if (operation?.operation === "subscription") {
          return invalidRequest(
            "Subscriptions require POST with Accept: text/event-stream.",
          );
        }
        return null;
      },
    };
  },
};

function invalidRequest(message: string) {
  return {
    http: { status: 400, headers: new HeaderMap() },
    body: {
      kind: "single" as const,
      singleResult: {
        errors: [{ message, extensions: { code: "BAD_REQUEST" } }],
      },
    },
  };
}

export function createSubscriptionHandler(
  server: ApolloServer,
  options: GraphQLModuleOptions,
  streams: Set<Response>,
) {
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
    await handle(req, res);
  };
}
