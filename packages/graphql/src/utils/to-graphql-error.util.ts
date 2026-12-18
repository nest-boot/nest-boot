import { STATUS_CODES } from "node:http";

import { HttpException, HttpStatus } from "@nestjs/common";
import { GraphQLError } from "graphql";

import { getExceptionMessage } from "./get-exception-message.util.js";
import { getValidationErrors } from "./get-validation-errors.util.js";

/**
 * Converts unhandled application errors at GraphQL execution boundaries.
 * @param error - Failure from a resolver, argument transform or subscription.
 * @param debug - Whether to include internal error messages and stacks.
 * @returns The original GraphQL error or its public representation.
 */
export function toGraphQLError(error: unknown, debug = true): GraphQLError {
  if (error instanceof GraphQLError) {
    return error;
  }

  if (error instanceof HttpException) {
    const status = error.getStatus();
    const response: unknown = error.getResponse();
    // An upstream Error used as the HTTP response can contain private details.
    const message =
      response instanceof Error
        ? (STATUS_CODES[status] ?? "Error")
        : getExceptionMessage(response);
    const validationErrors =
      status === 400 ? getValidationErrors(response) : undefined;

    return new GraphQLError(
      debug || status < 500 ? message : "Internal server error",
      {
        extensions: {
          code: validationErrors
            ? "BAD_USER_INPUT"
            : (error.errorCode ?? HttpStatus[status]),
          ...(validationErrors ? { validationErrors } : {}),
          ...(debug && !(response instanceof Error)
            ? { stack: error.stack }
            : {}),
        },
      },
    );
  }

  const cause = error instanceof Error ? error : new Error(String(error));
  return new GraphQLError(debug ? cause.message : "Internal server error", {
    extensions: {
      code: "INTERNAL_SERVER_ERROR",
      ...(debug ? { stack: cause.stack } : {}),
    },
  });
}
