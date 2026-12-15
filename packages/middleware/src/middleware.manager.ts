import { Injectable, type NestMiddleware, type Type } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";

import type { MiddlewareOptions } from "./interfaces/index.js";
import type { MiddlewareInstanceOrFunction } from "./types/index.js";
import { createMiddlewareHandler } from "./utils/create-middleware-handler.util.js";

/** Orders middleware by dependency and mounts it on the application's HTTP adapter. */
@Injectable()
export class MiddlewareManager {
  private readonly registrations = new Map<
    MiddlewareInstanceOrFunction,
    MiddlewareOptions
  >();
  private readonly fallbacks: MiddlewareInstanceOrFunction[] = [];
  private configured = false;

  /**
   * Creates the registry before Nest attaches its HTTP adapter.
   * @param httpAdapterHost - The current application's HTTP adapter host.
   */
  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  /**
   * Registers middleware before controllers. Paths are independent of the Nest global prefix.
   * @param middleware - A function or injected middleware instance.
   * @param options - Absolute route filters and required predecessors.
   * @returns This manager for chaining.
   * @throws {Error} If HTTP middleware has already been configured.
   */
  use(
    middleware: MiddlewareInstanceOrFunction,
    options: MiddlewareOptions = {},
  ): this {
    this.assertNotConfigured();
    this.registrations.set(middleware, options);
    return this;
  }

  /**
   * Appends an Express handler after application routes and before Nest's default 404.
   * @param middleware - Handler for requests that fell through the router.
   * @returns This manager for chaining.
   * @throws {Error} If HTTP middleware has already been configured.
   */
  useFallback(middleware: MiddlewareInstanceOrFunction): this {
    this.assertNotConfigured();
    this.fallbacks.push(middleware);
    return this;
  }

  /**
   * Mounts all handlers at the root so Express preserves the complete request URL.
   * @throws {Error} If configuration is repeated, dependencies are invalid or fallbacks require Express.
   * @internal
   */
  configure(): void {
    this.assertNotConfigured();
    this.configured = true;
    const adapter = this.httpAdapterHost.httpAdapter;
    const handlers = this.orderedMiddleware().map((middleware) =>
      createMiddlewareHandler(middleware, this.registrations.get(middleware)),
    );
    if (this.fallbacks.length) {
      if (adapter.getType() !== "express") {
        throw new Error(
          "MiddlewareManager.useFallback() requires the Nest Express adapter.",
        );
      }
      // Nest installs its 404 after controllers and all onModuleInit hooks,
      // including late adapter routes such as GraphQL. Intercept only that call.
      const setNotFoundHandler = adapter.setNotFoundHandler.bind(adapter);
      const fallbacks = this.fallbacks.map((middleware) =>
        createMiddlewareHandler(middleware),
      );
      adapter.setNotFoundHandler = (...args) => {
        adapter.setNotFoundHandler = setNotFoundHandler;
        for (const handler of fallbacks) {
          adapter.use(handler);
        }
        return setNotFoundHandler(...args);
      };
    }
    for (const handler of handlers) {
      adapter.use(handler);
    }
  }

  /** @throws {Error} If the stack has already been installed. */
  private assertNotConfigured(): void {
    if (this.configured) {
      throw new Error(
        "Register middleware in the module constructor before Nest configures HTTP middleware.",
      );
    }
  }

  /**
   * Visits each middleware's dependencies before the middleware itself.
   * @returns The ordered middleware instances and functions.
   * @throws {Error} If a dependency is missing or circular.
   */
  private orderedMiddleware(): MiddlewareInstanceOrFunction[] {
    const byType = new Map<Type<NestMiddleware>, NestMiddleware>();
    for (const middleware of this.registrations.keys()) {
      if (typeof middleware === "object") {
        byType.set(middleware.constructor as Type<NestMiddleware>, middleware);
      }
    }

    const ordered = new Set<MiddlewareInstanceOrFunction>();
    const visiting = new Set<MiddlewareInstanceOrFunction>();
    const visit = (middleware: MiddlewareInstanceOrFunction) => {
      if (ordered.has(middleware)) {
        return;
      }
      if (visiting.has(middleware)) {
        throw new Error("Circular dependency detected in middleware");
      }
      visiting.add(middleware);
      for (const type of this.registrations.get(middleware)?.dependencies ??
        []) {
        const dependency = byType.get(type);
        if (!dependency) {
          throw new Error(
            `Dependency middleware ${type.name} is not registered`,
          );
        }
        visit(dependency);
      }
      visiting.delete(middleware);
      ordered.add(middleware);
    };
    for (const middleware of this.registrations.keys()) {
      visit(middleware);
    }
    return [...ordered];
  }
}
