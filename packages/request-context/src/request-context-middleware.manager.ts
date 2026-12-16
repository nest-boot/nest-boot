import { Injectable, type OnApplicationShutdown } from "@nestjs/common";

import type { RequestContext } from "./request-context.js";
import type { RequestContextMiddlewareType } from "./types/request-context-middleware-type.type.js";

/** Orders and executes root request-context middleware for one Nest application. */
@Injectable()
export class RequestContextMiddlewareManager implements OnApplicationShutdown {
  private registrations = new Map<
    string,
    {
      middleware: RequestContextMiddlewareType;
      dependencies: readonly string[];
    }
  >();
  private stack: RequestContextMiddlewareType[] = [];

  /**
   * Registers or replaces middleware in this application.
   * @param name - Unique name within the application.
   * @param middleware - Handler wrapping the rest of the request.
   * @param dependencies - Middleware names to run first when registered.
   * @throws {Error} If the new dependency graph contains a cycle.
   */
  use(
    name: string,
    middleware: RequestContextMiddlewareType,
    dependencies: readonly string[] = [],
  ): void {
    const registrations = new Map(this.registrations);
    registrations.set(name, { middleware, dependencies });
    const ordered = new Map<string, RequestContextMiddlewareType>();
    const visiting = new Set<string>();
    const visit = (key: string) => {
      const entry = registrations.get(key);
      if (!entry || ordered.has(key)) {
        return;
      }
      if (visiting.has(key)) {
        throw new Error(`Circular dependency detected: ${key}`);
      }
      visiting.add(key);
      for (const dependency of entry.dependencies) {
        visit(dependency);
      }
      visiting.delete(key);
      ordered.set(key, entry.middleware);
    };
    for (const key of registrations.keys()) {
      visit(key);
    }

    this.registrations = registrations;
    this.stack = [...ordered.values()];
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
