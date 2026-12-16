import { MiddlewareManager, MiddlewareModule } from "@nest-boot/middleware";
import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";

import { RequestContextInterceptor } from "./request-context.interceptor.js";
import { RequestContextMiddleware } from "./request-context.middleware.js";
import { RequestContextMiddlewareManager } from "./request-context-middleware.manager.js";

/**
 * NestJS module that provides request context functionality.
 *
 * This module automatically sets up request context for HTTP requests
 * using both middleware (for Express) and interceptor (for GraphQL).
 * It stores the request and response objects in the context and makes
 * them available throughout the request lifecycle.
 *
 * Import `RequestContextModule` once in the root module to cover HTTP and GraphQL
 * requests, and import it in any module that injects `RequestContextMiddlewareManager` or `RequestContextMiddleware`.
 * @example
 * ```typescript
 * import { Module } from '@nestjs/common';
 * import { RequestContextModule } from '@nest-boot/request-context';
 *
 * @Module({
 *   imports: [RequestContextModule],
 * })
 * export class AppModule {}
 * ```
 * @example Using in a service
 * ```typescript
 * import { Injectable } from '@nestjs/common';
 * import { RequestContext, REQUEST } from '@nest-boot/request-context';
 * import { Request } from 'express';
 *
 * @Injectable()
 * export class MyService {
 *   getCurrentUser() {
 *     const req = RequestContext.get<Request>(REQUEST);
 *     return req?.user;
 *   }
 * }
 * ```
 */
@Module({
  imports: [MiddlewareModule],
  providers: [
    RequestContextMiddlewareManager,
    RequestContextMiddleware,
    {
      provide: APP_INTERCEPTOR,
      useClass: RequestContextInterceptor,
    },
  ],
  exports: [RequestContextMiddleware, RequestContextMiddlewareManager],
})
export class RequestContextModule {
  /**
   * Creates a new RequestContextModule instance.
   * @param middlewareManager - Middleware manager for registering the context middleware
   * @param requestContextMiddleware - The request context middleware instance
   */
  constructor(
    private readonly middlewareManager: MiddlewareManager,
    private readonly requestContextMiddleware: RequestContextMiddleware,
  ) {
    this.middlewareManager.use(this.requestContextMiddleware);
  }
}
