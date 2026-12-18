import { HttpException } from "@nestjs/common";
import { GraphQLError } from "graphql";
import { maskError } from "graphql-yoga";

import { toGraphQLError } from "./to-graphql-error.util.js";
import { toGraphQLRequestError } from "./to-graphql-request-error.util.js";

/**
 * Apply the same policy to context failures, ordinary results and streamed errors.
 * @param debug - Whether to expose internal details.
 * @param resolverErrors - Explicit errors raised by application resolvers.
 * @returns Yoga error masking callback.
 */
export function createMaskError(
  debug = false,
  resolverErrors: WeakSet<GraphQLError>,
) {
  return (error: unknown) => {
    if (!(error instanceof GraphQLError) || (!error.path && !error.cause)) {
      return toGraphQLRequestError(error, debug);
    }
    const cause = error.cause ?? error;
    if (error.path && cause instanceof HttpException) {
      const mapped = toGraphQLError(cause, debug);
      return new GraphQLError(mapped.message, {
        nodes: error.nodes,
        path: error.path,
        extensions: mapped.extensions,
      });
    }
    if (debug) {
      return error;
    }
    // GraphQL also reports scalar serialization failures as GraphQLErrors.
    if (
      error.path &&
      !(cause instanceof GraphQLError && resolverErrors.has(cause)) &&
      !error.extensions.code
    ) {
      return new GraphQLError("Internal server error", {
        path: error.path,
        nodes: error.nodes,
        extensions: { code: "INTERNAL_SERVER_ERROR" },
      });
    }
    return maskError(error, "Internal server error", false);
  };
}
