import type { NestMiddleware, Type } from "@nestjs/common";

import type { MiddlewareRoute } from "../types/index.js";
import type { MiddlewareOrder } from "./middleware-order.interface.js";

/** Registration options for middleware that runs before the application router. */
export interface MiddlewareOptions extends MiddlewareOrder<
  Type<NestMiddleware>
> {
  /** Routes to match. Omit to match every request. */
  include?: readonly MiddlewareRoute[];
  /** Routes to skip even when included. */
  exclude?: readonly MiddlewareRoute[];
}
