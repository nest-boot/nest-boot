import { HttpException } from "@nestjs/common";
import type { FieldNode } from "graphql";
import { GraphQLError } from "graphql";

import { isRecord } from "./is-record.util.js";
import { toGraphQLError } from "./to-graphql-error.util.js";

const requestStatus = new Map<unknown, number>([
  ["BAD_USER_INPUT", 400],
  ["UNAUTHENTICATED", 401],
  ["FORBIDDEN", 403],
  ["TOO_MANY_REQUESTS", 429],
  ["INTERNAL_SERVER_ERROR", 500],
]);

/**
 * Supplies the HTTP status for failures before Yoga starts execution.
 * @param error - Context creation or argument preparation failure.
 * @param debug - Whether to include internal error details.
 * @param nodes - Selections that triggered the argument transform.
 * @returns The request error with any explicit HTTP options preserved.
 */
export function toGraphQLRequestError(
  error: unknown,
  debug = true,
  nodes?: readonly FieldNode[],
): GraphQLError {
  const failure = toGraphQLError(error, debug);
  const status =
    error instanceof HttpException
      ? error.getStatus()
      : requestStatus.get(failure.extensions.code);
  const { http } = failure.extensions;
  if (status === undefined || (isRecord(http) && http.status !== undefined)) {
    return failure;
  }
  return new GraphQLError(failure.message, {
    nodes: failure.nodes ?? nodes,
    extensions: {
      ...failure.extensions,
      http: { ...(isRecord(http) ? http : {}), status },
    },
  });
}
