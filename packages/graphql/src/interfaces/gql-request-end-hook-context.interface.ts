import { GraphQLError } from "graphql";

import type { GqlRequestStartHookContext } from "./gql-request-start-hook-context.interface.js";

/**
 * Context passed to the "request end" hook.
 */
export interface GqlRequestEndHookContext extends GqlRequestStartHookContext {
  /**
   * Errors collected during the execution of the operation (if any).
   */
  errors?: readonly GraphQLError[];
  /**
   * Value returned from the corresponding "request start" hook.
   * Useful to carry over instrumentation state (spans, timestamps, etc.).
   */
  state?: unknown;
}
