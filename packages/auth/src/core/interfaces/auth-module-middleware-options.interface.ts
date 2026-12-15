import type { MiddlewareRoute } from "@nest-boot/middleware";

/** Options for configuring auth middleware route matching. */
export interface AuthModuleMiddlewareOptions {
  /** Routes to include in auth middleware processing. */
  includeRoutes?: readonly MiddlewareRoute[];
  /** Routes to exclude from auth middleware processing. */
  excludeRoutes?: readonly MiddlewareRoute[];
}
