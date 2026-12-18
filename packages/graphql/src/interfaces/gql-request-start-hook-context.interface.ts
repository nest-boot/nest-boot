/**
 * Context passed to the "request start" hook.
 */
export interface GqlRequestStartHookContext {
  /**
   * Raw GraphQL document sent by the client (if available).
   */
  query?: string;
  /**
   * Name of the operation being executed (if provided by the client).
   */
  operationName?: string;
  /**
   * Variables sent along with the operation.
   */
  variables?: Record<string, unknown>;
  /**
   * GraphQL context object associated with this request.
   */
  context?: Record<string, unknown>;
}
