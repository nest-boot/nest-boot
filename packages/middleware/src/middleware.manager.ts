import {
  Injectable,
  MiddlewareConsumer,
  NestMiddleware,
  Type,
} from "@nestjs/common";
import type { RouteInfo } from "@nestjs/common/interfaces/middleware/middleware-configuration.interface.js";
import { HttpAdapterHost } from "@nestjs/core";

import type {
  DeferredMiddlewarePath,
  MiddlewareConfig,
} from "./interfaces/index.js";
import { MiddlewareConfigurator } from "./middleware.configurator.js";
import {
  type MiddlewareFunction,
  MiddlewareInstanceOrFunction,
} from "./types/index.js";

/**
 * Service that manages middleware registration and topological ordering.
 *
 * Provides an API similar to NestJS `MiddlewareConsumer` but adds support
 * for dependency-based ordering and global route exclusions.
 */
@Injectable()
export class MiddlewareManager {
  private readonly fallbacks: MiddlewareInstanceOrFunction[] = [];

  /**
   * Creates the registry before Nest attaches its HTTP adapter.
   * @param httpAdapterHost - Required only when mounting Express fallback handlers.
   */
  constructor(private readonly httpAdapterHost?: HttpAdapterHost) {}

  /**
   * Whether NestJS has already flushed middleware registrations via `configure()`.
   * @internal
   */
  private configured = false;

  /**
   * Routes excluded from regular middleware processing.
   * @internal
   */
  private globalExcludeRoutes: (string | RouteInfo | DeferredMiddlewarePath)[] =
    [];

  /**
   * Map of middleware instances to their configurations.
   * @internal
   */
  public readonly middlewareConfigMap = new Map<
    MiddlewareInstanceOrFunction,
    MiddlewareConfig
  >();

  /**
   * Asserts that HTTP middlewares have not already been flushed to NestJS.
   * @throws {Error} When middleware registration or mutation occurs after `configure()` has run.
   * @internal
   */
  public assertNotConfigured(): void {
    if (this.configured) {
      throw new Error(
        "Cannot register or modify middleware after NestJS has configured HTTP middleware; call MiddlewareManager methods in the module constructor instead of onModuleInit() or later lifecycle hooks.",
      );
    }
  }

  /**
   * Returns middleware configs sorted by dependency order.
   * @returns Middleware configurations sorted by their configured order.
   * @internal
   */
  private get middlewareConfigs(): MiddlewareConfig[] {
    const sorted: MiddlewareInstanceOrFunction[] = [];
    const visited = new Set<MiddlewareInstanceOrFunction>();
    const visiting = new Set<MiddlewareInstanceOrFunction>();

    const typeToMiddleware = new Map<Type<NestMiddleware>, NestMiddleware>();
    for (const middleware of this.middlewareConfigMap.keys()) {
      if (typeof middleware === "object" && middleware.constructor) {
        typeToMiddleware.set(
          middleware.constructor as Type<NestMiddleware>,
          middleware,
        );
      }
    }

    const resolveDependencyMiddleware = (
      middlewareType: Type<NestMiddleware>,
    ) => {
      const middleware = typeToMiddleware.get(middlewareType);
      if (!middleware) {
        throw new Error(
          `Dependency middleware ${middlewareType.name} is not registered`,
        );
      }
      return middleware;
    };

    const dependencyMap = new Map<
      MiddlewareInstanceOrFunction,
      MiddlewareInstanceOrFunction[]
    >();

    for (const [middleware, config] of this.middlewareConfigMap) {
      dependencyMap.set(
        middleware,
        config.dependencyMiddlewares.map((dependencyMiddleware) =>
          resolveDependencyMiddleware(dependencyMiddleware),
        ),
      );
    }

    for (const [middleware, config] of this.middlewareConfigMap) {
      for (const afterMiddleware of config.afterMiddlewares) {
        const dependency = typeToMiddleware.get(afterMiddleware);
        if (dependency) {
          dependencyMap.get(middleware)?.push(dependency);
        }
      }

      for (const beforeMiddleware of config.beforeMiddlewares) {
        const dependent = typeToMiddleware.get(beforeMiddleware);
        if (dependent) {
          dependencyMap.get(dependent)?.push(middleware);
        }
      }
    }

    const visit = (middleware: MiddlewareInstanceOrFunction) => {
      if (visited.has(middleware)) {
        return;
      }

      if (visiting.has(middleware)) {
        throw new Error("Circular dependency detected in middleware");
      }

      visiting.add(middleware);

      const dependencies = dependencyMap.get(middleware) ?? [];
      for (const dependency of dependencies) {
        visit(dependency);
      }

      visiting.delete(middleware);
      visited.add(middleware);
      sorted.push(middleware);
    };

    for (const middleware of this.middlewareConfigMap.keys()) {
      visit(middleware);
    }

    return sorted
      .map((m) => this.middlewareConfigMap.get(m))
      .filter((config): config is MiddlewareConfig => config !== undefined);
  }

  /**
   * Creates a middleware configurator for the given middlewares.
   * @param middlewares - Middleware instances or functions to apply
   * @returns A {@link MiddlewareConfigurator} for specifying routes and options
   * @throws {Error} When called after NestJS has already configured HTTP middleware.
   */
  apply(
    ...middlewares: MiddlewareInstanceOrFunction[]
  ): MiddlewareConfigurator {
    this.assertNotConfigured();
    return new MiddlewareConfigurator(this, middlewares);
  }

  /**
   * Registers root-level Express fallbacks in order, after all Nest routes
   * and before the default 404. Calling next() continues the fallback chain.
   * @param middlewares - Handlers for requests that fell through the router.
   * @returns This manager for chaining.
   * @throws {Error} If Nest already configured middleware.
   */
  applyFallback(...middlewares: MiddlewareInstanceOrFunction[]): this {
    this.assertNotConfigured();
    this.fallbacks.push(...middlewares);
    return this;
  }

  /**
   * Adds routes to the global exclusion list for regular middleware.
   * @param routes - Paths, deferred paths or RouteInfo objects to exclude globally
   * @returns This manager for chaining
   * @throws {Error} When called after NestJS has already configured HTTP middleware.
   */
  globalExclude(
    ...routes: (string | RouteInfo | DeferredMiddlewarePath)[]
  ): this {
    this.assertNotConfigured();
    this.globalExcludeRoutes.push(...routes);
    return this;
  }

  /**
   * Applies all registered middleware configurations to the NestJS middleware consumer.
   * @param consumer - The NestJS middleware consumer from the module's configure method
   */
  configure(consumer: MiddlewareConsumer) {
    const configs = this.middlewareConfigs;
    this.configured = true;
    if (this.fallbacks.length) {
      this.installFallbacks();
    }

    // Reuse the same string for a mount and all its exclusions. Nest handles
    // strings as subtrees and RouteInfo objects as exact route patterns.
    const paths = new Map<DeferredMiddlewarePath, string>();
    const resolve = <T extends string | RouteInfo | Type>(
      route: T | DeferredMiddlewarePath,
    ): T | string => {
      if (typeof route !== "object" || !("resolvePath" in route)) {
        return route;
      }
      const path = paths.get(route) ?? route.resolvePath();
      paths.set(route, path);
      return path;
    };

    for (const config of configs) {
      const proxy = consumer.apply(config.middleware);

      const excludeRoutes = config.disabledGlobalExcludeRoutes
        ? config.excludeRoutes
        : [...this.globalExcludeRoutes, ...config.excludeRoutes];

      if (excludeRoutes.length > 0) {
        proxy.exclude(...excludeRoutes.map(resolve));
      }

      proxy.forRoutes(...config.routes.map(resolve));
    }
  }

  /**
   * Nest calls setNotFoundHandler after controllers and all module init hooks.
   * Intercept that registration once on this adapter and keep Nest's original
   * not-found and error handlers downstream.
   * @throws {Error} If fallback handlers are configured without Express.
   */
  private installFallbacks(): void {
    const adapter = this.httpAdapterHost?.httpAdapter;
    if (adapter?.getType() !== "express") {
      throw new Error(
        "MiddlewareManager.applyFallback() requires the Nest Express adapter.",
      );
    }

    const setNotFoundHandler = adapter.setNotFoundHandler.bind(adapter);
    adapter.setNotFoundHandler = (...args) => {
      adapter.setNotFoundHandler = setNotFoundHandler;
      for (const middleware of this.fallbacks) {
        const handler: MiddlewareFunction = (req, res, next) =>
          "use" in middleware
            ? middleware.use(req, res, next)
            : middleware(req, res, next);
        adapter.use(handler);
      }
      return setNotFoundHandler(...args);
    };
  }
}
