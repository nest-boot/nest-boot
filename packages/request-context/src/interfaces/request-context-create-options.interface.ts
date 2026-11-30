import { RequestContext } from "../request-context.js";
import type { RequestContextDependencyResolver } from "../types/request-context-dependency-resolver.type.js";

/**
 * Options for creating a new RequestContext instance.
 */
export interface RequestContextCreateOptions {
  /** Lazy fallback used to resolve application dependencies. */
  dependencyResolver?: RequestContextDependencyResolver;

  /**
   * Unique identifier for the request context.
   * If not provided, a random UUID will be generated.
   */
  id?: string;

  /**
   * Application-level lifecycle category for this context.
   *
   * This value does not mirror NestJS `ExecutionContext.getType()`. Contexts
   * created by the built-in HTTP request middleware and interceptor use
   * `"http"`, including GraphQL resolver executions within a request. Other
   * integrations select categories for their lifecycle, such as `"queue"` or
   * `"repl"`; callers creating contexts directly may use categories such as
   * `"job"`.
   */
  type: string;

  /**
   * Parent context for creating nested/child contexts.
   * Child contexts can access values from parent contexts.
   */
  parent?: RequestContext;
}
