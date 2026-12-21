import { Injectable } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";

import type { MiddlewareOptions } from "./interfaces/index.js";
import type { MiddlewareInstanceOrFunction } from "./types/index.js";
import { createMiddlewareHandler } from "./utils/create-middleware-handler.util.js";
import { orderMiddleware } from "./utils/order-middleware.util.js";

/** Orders middleware by relative position and mounts it on the application's HTTP adapter. */
@Injectable()
export class MiddlewareManager {
  private readonly registrations = new Map<
    MiddlewareInstanceOrFunction,
    MiddlewareOptions
  >();
  private configured = false;

  /**
   * Creates the registry before Nest attaches its HTTP adapter.
   * @param httpAdapterHost - The current application's HTTP adapter host.
   */
  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  /**
   * Registers middleware before controllers. Paths are independent of the Nest global prefix.
   * @param middleware - A function or injected middleware instance.
   * @param options - Absolute route filters and relative ordering hints.
   * @returns This manager for chaining.
   * @throws {Error} If HTTP middleware has already been configured.
   * @throws {TypeError} If the removed dependencies option is present.
   */
  use(
    middleware: MiddlewareInstanceOrFunction,
    options: MiddlewareOptions = {},
  ): this {
    this.assertNotConfigured();
    if ("dependencies" in options) {
      throw new TypeError(
        "Replace middleware dependencies with the after option.",
      );
    }
    this.registrations.set(middleware, options);
    return this;
  }

  /**
   * Mounts ordered handlers at the adapter root to preserve the complete request URL.
   * @throws {Error} If configuration is repeated or ordering hints form a cycle.
   * @internal
   */
  configure(): void {
    this.assertNotConfigured();
    this.configured = true;
    const adapter = this.httpAdapterHost.httpAdapter;
    const handlers = orderMiddleware(
      this.registrations,
      (middleware) => middleware.constructor,
    ).map(([middleware, options]) =>
      createMiddlewareHandler(middleware, options),
    );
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
}
