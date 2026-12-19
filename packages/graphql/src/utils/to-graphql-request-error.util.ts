import { HttpException } from "@nestjs/common";
import type { FieldNode } from "graphql";
import { GraphQLError } from "graphql";

import { toGraphQLError } from "./to-graphql-error.util.js";

/**
 * Preserves GraphQL errors and supplies the Nest status for pre-execution failures.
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
  if (error instanceof GraphQLError) {
    return error;
  }
  const cause = error instanceof Error ? error : new Error(String(error));
  const { message, extensions } = toGraphQLError(cause, debug);
  if (cause instanceof HttpException) {
    return new GraphQLError(message, {
      nodes,
      extensions: { ...extensions, http: { status: cause.getStatus() } },
    });
  }
  // Yoga recognizes unexpected failures by their original non-GraphQL cause.
  return new GraphQLError(message, { nodes, extensions, cause });
}
