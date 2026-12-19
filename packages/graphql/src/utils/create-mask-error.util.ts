import { HttpException, HttpStatus } from "@nestjs/common";
import { GraphQLError } from "graphql";
import { maskError } from "graphql-yoga";

import { GraphQLBadUserInputError } from "../errors/graphql-bad-user-input.error.js";
import { toGraphQLError } from "./to-graphql-error.util.js";
import { toGraphQLRequestError } from "./to-graphql-request-error.util.js";

const INTERNAL_MESSAGE = "Internal server error";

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
    if (!(error instanceof GraphQLError)) {
      return debug || error instanceof HttpException
        ? toGraphQLRequestError(error, debug)
        : maskError(error, INTERNAL_MESSAGE, false);
    }
    const { cause, nodes, path, source, positions } = error;
    // A located resolver error may wrap a public GraphQLError with a private cause.
    if (
      resolverErrors.has(error) ||
      (cause instanceof GraphQLError && resolverErrors.has(cause))
    ) {
      return error;
    }
    const location = { nodes, path, source, positions };
    const { http } = error.extensions;
    // Only input errors that stop the whole request should affect the response status.
    if (error instanceof GraphQLBadUserInputError && !path && !http) {
      return new GraphQLError(error.message, {
        ...location,
        extensions: {
          ...error.extensions,
          http: { status: HttpStatus.BAD_REQUEST },
        },
      });
    }
    if (cause instanceof HttpException) {
      const { message, extensions } = toGraphQLError(cause, debug);
      return new GraphQLError(message, {
        ...location,
        extensions: http ? { ...extensions, http } : extensions,
      });
    }
    if (debug) {
      return error;
    }
    const masked = maskError(error, INTERNAL_MESSAGE, false);
    // Yoga trusts native GraphQLErrors, including scalar failures containing raw values.
    if (masked === error && path && !error.extensions.code) {
      return new GraphQLError(INTERNAL_MESSAGE, {
        ...location,
        extensions: {
          code: "INTERNAL_SERVER_ERROR",
          ...(http ? { http } : {}),
        },
      });
    }
    return masked;
  };
}
