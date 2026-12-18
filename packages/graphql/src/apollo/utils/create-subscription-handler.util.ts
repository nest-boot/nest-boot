import type { ApolloServer, BaseContext } from "@apollo/server";
import type { Request, Response } from "express";
import type { ExecutionResult } from "graphql";
import { GraphQLError } from "graphql";
import { createHandler } from "graphql-sse/lib/use/express";

import type { GraphQLModuleOptions } from "../../interfaces/graphql-module-options.interface.js";
import { SubscriptionRequest } from "../subscription-request.js";

/**
 * @param server Apollo server handling the operation.
 * @param options Configuration for this declaration.
 * @param streams Active subscription streams.
 * @returns HTTP handler for GraphQL subscriptions.
 */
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
        if (error instanceof GraphQLError) {
          return { errors: [error] };
        }
        throw error;
      }
      try {
        const { body } = await server.executeOperation(
          { ...params, http },
          { contextValue },
        );
        // Shutdown or disconnect can race an asynchronous subscription resolver.
        if (res.writableEnded || res.destroyed) {
          throw closed;
        }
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
        await http.stream?.return?.();
      }
    },
    onNext(_ctx, _req, result) {
      const format = options.formatError;
      if (!result.errors || !format) {
        return;
      }
      return {
        ...result,
        errors: result.errors.map((error) => {
          if (!(error instanceof GraphQLError)) {
            return error;
          }
          // Transport metadata such as response headers does not belong in an event.
          const formatted = error.toJSON();
          const { http, ...extensions } = formatted.extensions ?? {};
          return format(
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
      if (error !== closed) {
        throw error;
      }
    }
  };
}
