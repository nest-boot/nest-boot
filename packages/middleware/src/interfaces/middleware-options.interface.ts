import type { NestMiddleware, Type } from "@nestjs/common";

import type { MiddlewareRoute } from "../types/index.js";

/** Registration options for middleware that runs before the application router. */
export interface MiddlewareOptions {
  /** Routes to match. Omit to match every request. */
  include?: readonly MiddlewareRoute[];
  /** Routes to skip even when included. */
  exclude?: readonly MiddlewareRoute[];
  /** Registered middleware classes that must run earlier in the stack. */
  dependencies?: readonly Type<NestMiddleware>[];
}
