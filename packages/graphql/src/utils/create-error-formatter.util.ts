import { unwrapResolverError } from "@apollo/server/errors";
import { HttpException } from "@nestjs/common";
import { GraphQLError } from "graphql";

import type { GraphQLModuleOptions } from "#engine/graphql/index.js";

import { toGraphQLError } from "./to-graphql-error.util.js";

/**
 * Applies the same final error policy to JSON responses and SSE events.
 * @param options - Error settings and optional application formatter.
 * @param resolverErrors - Errors already mapped or explicitly exposed by resolvers.
 * @returns The formatter invoked by Apollo and the subscription transport.
 */
export function createErrorFormatter(
  options: GraphQLModuleOptions,
  resolverErrors: WeakSet<GraphQLError>,
): NonNullable<GraphQLModuleOptions["formatError"]> {
  return (formatted, original) => {
    const cause = unwrapResolverError(original);
    const publicError =
      cause instanceof GraphQLError &&
      (resolverErrors.has(cause) || cause.extensions.code !== undefined);
    // Apollo wraps exceptions from operation hooks without assigning a field path.
    const requestFailure =
      original instanceof GraphQLError &&
      !formatted.path &&
      original.originalError &&
      formatted.extensions?.code === "INTERNAL_SERVER_ERROR";
    if (
      formatted.path &&
      cause instanceof HttpException &&
      (options.autoTransformHttpErrors !== false ||
        (options.debug === false && cause.getStatus() >= 500))
    ) {
      const { message, extensions } = toGraphQLError(cause, options.debug);
      formatted = { ...formatted, message, extensions };
    } else if (
      options.debug === false &&
      (requestFailure || (formatted.path && !publicError))
    ) {
      // graphql-js also uses GraphQLError for serialization errors containing raw values.
      formatted = {
        ...formatted,
        message: "Internal server error",
        extensions: { code: "INTERNAL_SERVER_ERROR" },
      };
    }
    return options.formatError
      ? options.formatError(formatted, original)
      : formatted;
  };
}
