import { RequestContext } from "../request-context.js";

/**
 * Middleware function type for request context.
 * Middlewares are executed in order when running a request context.
 * @template T - The return type of the middleware chain
 * @param ctx - The current request context
 * @param next - Function to call the next middleware in the chain
 * @returns A promise resolving to the result of the middleware chain
 */
export type RequestContextMiddlewareType = <T>(
  ctx: RequestContext,
  next: () => Promise<T>,
) => Promise<T>;
