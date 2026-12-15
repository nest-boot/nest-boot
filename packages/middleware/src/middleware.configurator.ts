import { NestMiddleware, Type } from "@nestjs/common";
import type { RouteInfo } from "@nestjs/common/interfaces/middleware/middleware-configuration.interface.js";

import type { DeferredMiddlewarePath } from "./interfaces/index.js";
import type { MiddlewareManager } from "./middleware.manager.js";
import { MiddlewareInstanceOrFunction } from "./types/index.js";

/**
 * Fluent configurator for applying middlewares to routes.
 *
 * Provides a chainable API for specifying route patterns, exclusions,
 * and dependency ordering when registering middleware.
 */
export class MiddlewareConfigurator {
  /**
   * Whether global route exclusions are disabled for these middlewares.
   * @internal
   */
  private disabledGlobalExcludeRoutes = false;

  /**
   * Routes excluded from middleware processing.
   * @internal
   */
  private readonly excludeRoutes: (
    | string
    | RouteInfo
    | DeferredMiddlewarePath
  )[] = [];

  /**
   * Middleware types that must run before this middleware.
   * @internal
   */
  private readonly dependencyMiddlewares: Type<NestMiddleware>[] = [];

  /**
   * Middleware types that should run before this middleware when registered.
   * @internal
   */
  private readonly afterMiddlewares: Type<NestMiddleware>[] = [];

  /**
   * Middleware types that should run after this middleware when registered.
   * @internal
   */
  private readonly beforeMiddlewares: Type<NestMiddleware>[] = [];

  /**
   * Creates a new MiddlewareConfigurator instance.
   * @param manager - The middleware manager that owns this configurator
   * @param middlewares - The middleware instances or functions to configure
   */
  constructor(
    private readonly manager: MiddlewareManager,
    private readonly middlewares: MiddlewareInstanceOrFunction[],
  ) {}

  /**
   * Disables global route exclusions for these middlewares.
   * @returns This configurator for chaining
   * @throws {Error} When called after NestJS has already configured HTTP middleware.
   */
  public disableGlobalExcludeRoutes(): this {
    this.manager.assertNotConfigured();
    this.disabledGlobalExcludeRoutes = true;
    return this;
  }

  /**
   * Excludes specific routes from middleware processing.
   * @param routes - Paths, deferred paths or RouteInfo objects to exclude
   * @returns This configurator for chaining
   * @throws {Error} When called after NestJS has already configured HTTP middleware.
   */
  public exclude(
    ...routes: (string | RouteInfo | DeferredMiddlewarePath)[]
  ): this {
    this.manager.assertNotConfigured();
    this.excludeRoutes.push(...routes);
    return this;
  }

  /**
   * Declares middlewares that should run after this middleware when registered.
   *
   * This is a soft ordering hint. Unregistered middleware types are ignored.
   * @param beforeMiddlewares - Middleware types that should run after this middleware
   * @returns This configurator for chaining
   * @throws {Error} When called after NestJS has already configured HTTP middleware.
   */
  public before(...beforeMiddlewares: Type<NestMiddleware>[]): this {
    this.manager.assertNotConfigured();
    this.beforeMiddlewares.push(...beforeMiddlewares);
    return this;
  }

  /**
   * Declares middlewares that should run before this middleware when registered.
   *
   * This is a soft ordering hint. Unregistered middleware types are ignored.
   * @param afterMiddlewares - Middleware types that should run before this middleware
   * @returns This configurator for chaining
   * @throws {Error} When called after NestJS has already configured HTTP middleware.
   */
  public after(...afterMiddlewares: Type<NestMiddleware>[]): this {
    this.manager.assertNotConfigured();
    this.afterMiddlewares.push(...afterMiddlewares);
    return this;
  }

  /**
   * Declares middleware dependencies for ordering. Dependencies must be registered
   * and must run before this middleware.
   *
   * This is a hard prerequisite. An unregistered dependency throws during
   * middleware configuration.
   * @param dependencyMiddlewares - Middleware types that must run before this middleware
   * @returns This configurator for chaining
   * @throws {Error} When called after NestJS has already configured HTTP middleware.
   */
  public dependencies(...dependencyMiddlewares: Type<NestMiddleware>[]): this {
    this.manager.assertNotConfigured();
    this.dependencyMiddlewares.push(...dependencyMiddlewares);
    return this;
  }

  /**
   * Applies the configured middlewares to the specified routes.
   * @param routes - Paths, deferred paths, controller types or RouteInfo objects
   * @returns The parent {@link MiddlewareManager} for further configuration
   * @throws {Error} When called after NestJS has already configured HTTP middleware.
   */
  public forRoutes(
    ...routes: (string | Type | RouteInfo | DeferredMiddlewarePath)[]
  ): MiddlewareManager {
    this.manager.assertNotConfigured();
    if (routes.length === 0) {
      return this.manager;
    }

    this.middlewares.forEach((middleware) => {
      this.manager.middlewareConfigMap.set(middleware, {
        middleware: (req, res, next) => {
          if ("use" in middleware) {
            return middleware.use(req, res, next);
          }

          return middleware(req, res, next);
        },
        routes,
        excludeRoutes: this.excludeRoutes,
        dependencyMiddlewares: this.dependencyMiddlewares,
        afterMiddlewares: this.afterMiddlewares,
        beforeMiddlewares: this.beforeMiddlewares,
        disabledGlobalExcludeRoutes: this.disabledGlobalExcludeRoutes,
      });
    });

    return this.manager;
  }
}
