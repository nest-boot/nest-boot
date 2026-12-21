import { orderMiddleware } from "@nest-boot/middleware";
import { Injectable, type OnApplicationShutdown } from "@nestjs/common";

import type { RequestContext } from "./request-context.js";
import type { RequestContextMiddlewareOptions } from "./types/request-context-middleware-options.type.js";
import type { RequestContextMiddlewareType } from "./types/request-context-middleware-type.type.js";

/** Orders and executes root request-context middleware for one Nest application. */
@Injectable()
export class RequestContextMiddlewareManager implements OnApplicationShutdown {
  private registrations = new Map<
    string,
    RequestContextMiddlewareOptions & {
      middleware: RequestContextMiddlewareType;
    }
  >();
  private stack: RequestContextMiddlewareType[] = [];

  /**
   * Registers or replaces middleware in this application.
   * @param name - Unique name within the application.
   * @param middleware - Handler wrapping the rest of the request.
   * @param options - Relative ordering hints for this middleware.
   * @throws {Error} If the new ordering hints introduce a cycle.
   * @throws {TypeError} If given a legacy array of middleware names.
   */
  use(
    name: string,
    middleware: RequestContextMiddlewareType,
    options: RequestContextMiddlewareOptions = {},
  ): void {
    if (Array.isArray(options)) {
      throw new TypeError(
        "Replace the middleware name array with { after: names }.",
      );
    }
    const registrations = new Map(this.registrations);
    registrations.set(name, { ...options, middleware });
    const ordered = orderMiddleware(registrations, (key) => key);

    this.registrations = registrations;
    this.stack = ordered.map(([, entry]) => entry.middleware);
  }

  /**
   * Executes a snapshot of the stack within an active root context.
   * @param ctx - Active request context.
   * @param callback - Work wrapped by the middleware.
   * @returns The result of the chain.
   * @internal
   */
  async execute<T>(
    ctx: RequestContext,
    callback: (ctx: RequestContext) => T | Promise<T>,
  ): Promise<T> {
    const stack = this.stack;
    let index = 0;
    const next = async (): Promise<T> => {
      const middleware = stack[index++];
      return middleware ? await middleware<T>(ctx, next) : await callback(ctx);
    };
    return await next();
  }

  /** Releases this application's registrations without changing in-flight stacks. */
  onApplicationShutdown(): void {
    this.registrations.clear();
    this.stack = [];
  }
}
