import { MiddlewareConsumer, NestMiddleware } from "@nestjs/common";
import type { HttpAdapterHost } from "@nestjs/core";

import * as MiddlewareExports from "./index.js";
import { MiddlewareManager } from "./middleware.manager.js";
import { MiddlewareModule } from "./middleware.module.js";
import { MiddlewareFunction } from "./types/index.js";

abstract class RecordingMiddleware implements NestMiddleware {
  constructor(
    private readonly name: string,
    private readonly calls: string[],
  ) {}

  use(_req: unknown, _res: unknown, next: () => void) {
    this.calls.push(this.name);
    next();
  }
}

class FirstMiddleware extends RecordingMiddleware {}
class SecondMiddleware extends RecordingMiddleware {}
class MissingMiddleware extends RecordingMiddleware {}

const createMiddlewareConsumer = () => {
  const middlewares: MiddlewareFunction[] = [];
  const proxy = {
    exclude: vi.fn().mockReturnThis(),
    forRoutes: vi.fn().mockReturnThis(),
  };
  const consumer = {
    apply: vi.fn((middleware: MiddlewareFunction) => {
      middlewares.push(middleware);
      return proxy;
    }),
  } as unknown as MiddlewareConsumer;

  return { consumer, middlewares, proxy };
};

const collectMiddlewares = (manager: MiddlewareManager) => {
  const { consumer, middlewares } = createMiddlewareConsumer();

  manager.configure(consumer);

  return middlewares;
};

const runMiddlewares = (middlewares: MiddlewareFunction[]) => {
  for (const middleware of middlewares) {
    middleware({}, {}, vi.fn());
  }
};

describe("MiddlewareManager", () => {
  it("exports middleware APIs from the package entrypoint", () => {
    expect(MiddlewareExports.MiddlewareManager).toBe(MiddlewareManager);
    expect(MiddlewareExports.MiddlewareModule).toBe(MiddlewareModule);
  });

  it("resolves a shared subtree only once when Nest consumes the routes", () => {
    const manager = new MiddlewareManager();
    const { consumer, proxy } = createMiddlewareConsumer();
    const route = { resolvePath: vi.fn(() => "/auth") };
    manager.globalExclude(route);
    manager.apply(vi.fn<MiddlewareFunction>()).forRoutes("/");
    manager
      .apply(vi.fn<MiddlewareFunction>())
      .disableGlobalExcludeRoutes()
      .forRoutes(route);
    expect(route.resolvePath).not.toHaveBeenCalled();

    route.resolvePath.mockReturnValue("/api/auth");
    manager.configure(consumer);

    expect(route.resolvePath).toHaveBeenCalledTimes(1);
    expect(proxy.exclude).toHaveBeenCalledWith("/api/auth");
    expect(proxy.forRoutes).toHaveBeenCalledWith("/api/auth");
  });

  it("applies middleware after target middleware", () => {
    const calls: string[] = [];
    const first = new FirstMiddleware("first", calls);
    const second = new SecondMiddleware("second", calls);
    const manager = new MiddlewareManager();

    manager.apply(second).after(FirstMiddleware).forRoutes("*");
    manager.apply(first).forRoutes("*");

    runMiddlewares(collectMiddlewares(manager));

    expect(calls).toEqual(["first", "second"]);
  });

  it("applies hard dependency middleware before current middleware", () => {
    const calls: string[] = [];
    const first = new FirstMiddleware("first", calls);
    const second = new SecondMiddleware("second", calls);
    const manager = new MiddlewareManager();

    manager.apply(second).dependencies(FirstMiddleware).forRoutes("*");
    manager.apply(first).forRoutes("*");

    runMiddlewares(collectMiddlewares(manager));

    expect(calls).toEqual(["first", "second"]);
  });

  it("applies middleware before target middleware", () => {
    const calls: string[] = [];
    const first = new FirstMiddleware("first", calls);
    const second = new SecondMiddleware("second", calls);
    const manager = new MiddlewareManager();

    manager.apply(second).forRoutes("*");
    manager.apply(first).before(SecondMiddleware).forRoutes("*");

    runMiddlewares(collectMiddlewares(manager));

    expect(calls).toEqual(["first", "second"]);
  });

  it("ignores after target middleware when it is not registered", () => {
    const calls: string[] = [];
    const first = new FirstMiddleware("first", calls);
    const manager = new MiddlewareManager();

    manager.apply(first).after(MissingMiddleware).forRoutes("*");

    runMiddlewares(collectMiddlewares(manager));

    expect(calls).toEqual(["first"]);
  });

  it("ignores before target middleware when it is not registered", () => {
    const calls: string[] = [];
    const first = new FirstMiddleware("first", calls);
    const manager = new MiddlewareManager();

    manager.apply(first).before(MissingMiddleware).forRoutes("*");

    runMiddlewares(collectMiddlewares(manager));

    expect(calls).toEqual(["first"]);
  });

  it("throws when dependencies reference an unregistered middleware", () => {
    const calls: string[] = [];
    const first = new FirstMiddleware("first", calls);
    const manager = new MiddlewareManager();

    manager.apply(first).dependencies(MissingMiddleware).forRoutes("*");

    expect(() => collectMiddlewares(manager)).toThrow(
      "Dependency middleware MissingMiddleware is not registered",
    );
  });

  it("throws when middleware ordering is circular", () => {
    const calls: string[] = [];
    const first = new FirstMiddleware("first", calls);
    const second = new SecondMiddleware("second", calls);
    const manager = new MiddlewareManager();

    manager.apply(first).before(SecondMiddleware).forRoutes("*");
    manager.apply(second).before(FirstMiddleware).forRoutes("*");

    expect(() => collectMiddlewares(manager)).toThrow(
      "Circular dependency detected in middleware",
    );
  });

  it("applies function middleware with route exclusions", () => {
    const calls: string[] = [];
    const manager = new MiddlewareManager();
    const { consumer, middlewares, proxy } = createMiddlewareConsumer();

    manager
      .globalExclude("/global")
      .apply((_req, _res, next) => {
        calls.push("function");
        next();
      })
      .exclude("/local")
      .forRoutes("/route");

    manager.configure(consumer);
    runMiddlewares(middlewares);

    expect(proxy.exclude).toHaveBeenCalledWith("/global", "/local");
    expect(proxy.forRoutes).toHaveBeenCalledWith("/route");
    expect(calls).toEqual(["function"]);
  });

  it("preserves the promise returned by function middleware", () => {
    const expected = Promise.resolve("done");
    const manager = new MiddlewareManager();

    manager.apply(() => expected).forRoutes("*");

    const [middleware] = collectMiddlewares(manager);

    expect(middleware({}, {}, vi.fn())).toBe(expected);
  });

  it("preserves the promise returned by class middleware", () => {
    const expected = Promise.resolve("done");
    class AsyncMiddleware implements NestMiddleware {
      use() {
        return expected;
      }
    }
    const manager = new MiddlewareManager();

    manager.apply(new AsyncMiddleware()).forRoutes("*");

    const [wrappedMiddleware] = collectMiddlewares(manager);

    expect(wrappedMiddleware({}, {}, vi.fn())).toBe(expected);
  });

  it("can disable global exclude routes for a middleware", () => {
    const calls: string[] = [];
    const first = new FirstMiddleware("first", calls);
    const manager = new MiddlewareManager();
    const { consumer, proxy } = createMiddlewareConsumer();

    manager
      .globalExclude("/global")
      .apply(first)
      .disableGlobalExcludeRoutes()
      .exclude("/local")
      .forRoutes("/route");

    manager.configure(consumer);

    expect(proxy.exclude).toHaveBeenCalledWith("/local");
    expect(proxy.exclude).not.toHaveBeenCalledWith("/global");
  });

  it("returns manager without registering middleware when no routes are provided", () => {
    const calls: string[] = [];
    const first = new FirstMiddleware("first", calls);
    const manager = new MiddlewareManager();

    expect(manager.apply(first).forRoutes()).toBe(manager);
    expect(collectMiddlewares(manager)).toEqual([]);
  });

  it("mounts fallbacks once, after routes and before the adapter 404", () => {
    const calls: string[] = [];
    const handlers: MiddlewareFunction[] = [];
    const adapter = {
      getType: () => "express",
      use(handler: MiddlewareFunction) {
        handlers.push(handler);
      },
      setNotFoundHandler: vi.fn(
        (handler: MiddlewareFunction, _prefix: string) => {
          handlers.push(handler);
        },
      ),
    };
    const registered = adapter.setNotFoundHandler;
    const host = { httpAdapter: adapter } as unknown as HttpAdapterHost;
    const manager = new MiddlewareManager(host);
    const first = new FirstMiddleware("fallback", calls);
    const notFound = () => calls.push("404");
    manager.applyFallback(first, () => calls.push("second"));
    expect(collectMiddlewares(manager)).toEqual([]);
    expect(handlers).toHaveLength(0);
    adapter.use(() => calls.push("controller"));
    adapter.setNotFoundHandler(notFound, "api");
    adapter.setNotFoundHandler(notFound, "other");
    expect(registered).toHaveBeenCalledWith(notFound, "api");
    runMiddlewares(handlers);
    expect(calls).toEqual(["controller", "fallback", "second", "404", "404"]);
  });

  it("only requires Express when a fallback was registered", () => {
    const host = {
      httpAdapter: { getType: () => "fastify" },
    } as unknown as HttpAdapterHost;
    const manager = new MiddlewareManager(host);
    manager.applyFallback(() => undefined);
    expect(() => collectMiddlewares(manager)).toThrow(
      "requires the Nest Express adapter",
    );
  });

  it("delegates module configuration to the middleware manager", () => {
    const configure = vi.fn();
    const manager = {
      configure,
    } as unknown as MiddlewareManager;
    const consumer = {} as MiddlewareConsumer;
    const module = new MiddlewareModule(manager);

    module.configure(consumer);

    expect(configure).toHaveBeenCalledWith(consumer);
  });

  it("throws when apply, globalExclude, or configurator methods are called after configure()", () => {
    const calls: string[] = [];
    const first = new FirstMiddleware("first", calls);
    const second = new SecondMiddleware("second", calls);
    const manager = new MiddlewareManager();
    const pendingConfigurator = manager.apply(second);

    manager.apply(first).forRoutes("*");
    collectMiddlewares(manager);

    const expectedMessage =
      "Cannot register or modify middleware after NestJS has configured HTTP middleware; call MiddlewareManager methods in the module constructor instead of onModuleInit() or later lifecycle hooks.";

    expect(() => manager.apply(second)).toThrow(expectedMessage);
    expect(() => manager.applyFallback(second)).toThrow(expectedMessage);
    expect(() => manager.globalExclude("/health")).toThrow(expectedMessage);
    expect(() => pendingConfigurator.disableGlobalExcludeRoutes()).toThrow(
      expectedMessage,
    );
    expect(() => pendingConfigurator.exclude("/health")).toThrow(
      expectedMessage,
    );
    expect(() => pendingConfigurator.before(FirstMiddleware)).toThrow(
      expectedMessage,
    );
    expect(() => pendingConfigurator.after(FirstMiddleware)).toThrow(
      expectedMessage,
    );
    expect(() => pendingConfigurator.dependencies(FirstMiddleware)).toThrow(
      expectedMessage,
    );
    expect(() => pendingConfigurator.forRoutes("*")).toThrow(expectedMessage);
  });
});
