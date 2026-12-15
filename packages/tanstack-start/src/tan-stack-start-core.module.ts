import { MiddlewareManager, MiddlewareModule } from "@nest-boot/middleware";
import {
  RequestContextMiddleware,
  RequestContextModule,
} from "@nest-boot/request-context";
import { Module } from "@nestjs/common";

import { TanStackStartMiddleware } from "./middlewares/tan-stack-start.middleware.js";

/** Registers one web handler after Nest Boot establishes the HTTP request context. */
@Module({
  imports: [MiddlewareModule, RequestContextModule],
  providers: [TanStackStartMiddleware],
})
export class TanStackStartCoreModule {
  /**
   * Registers middleware before Nest configures the application router.
   * @param middlewareManager - Shared middleware registry.
   * @param tanStackStartMiddleware - Handler shared by static and configured imports.
   */
  constructor(
    middlewareManager: MiddlewareManager,
    tanStackStartMiddleware: TanStackStartMiddleware,
  ) {
    if (tanStackStartMiddleware.enabled) {
      middlewareManager
        .apply(tanStackStartMiddleware)
        .dependencies(RequestContextMiddleware)
        .forRoutes("/");
    }
  }
}
