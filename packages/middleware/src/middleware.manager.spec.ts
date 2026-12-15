import { type NestMiddleware, RequestMethod } from "@nestjs/common";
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

const createRegistry = (type = "express") => {
  const handlers: MiddlewareFunction[] = [];
  const adapter = {
    getType: () => type,
    use: (handler: MiddlewareFunction) => handlers.push(handler),
    setNotFoundHandler: vi.fn((handler: MiddlewareFunction, _prefix: string) =>
      handlers.push(handler),
    ),
  };
  const manager = new MiddlewareManager({
    httpAdapter: adapter,
  } as unknown as HttpAdapterHost);
  return { manager, adapter, handlers };
};

describe("MiddlewareManager", () => {
  it("exports the registry and module", () => {
    expect(MiddlewareExports.MiddlewareManager).toBe(MiddlewareManager);
    expect(MiddlewareExports.MiddlewareModule).toBe(MiddlewareModule);
  });

  it("mounts shared prerequisites once before their dependents", () => {
    const { manager, handlers } = createRegistry();
    const calls: string[] = [];
    const first = new FirstMiddleware("first", calls);
    const second = new SecondMiddleware("second", calls);
    manager
      .use(() => calls.push("third"), {
        dependencies: [SecondMiddleware, FirstMiddleware],
      })
      .use(second, { dependencies: [FirstMiddleware] })
      .use(first);
    expect(handlers).toHaveLength(0);
    new MiddlewareModule(manager).configure();
    for (const handler of handlers) {
      handler({}, {}, vi.fn());
    }
    expect(calls).toEqual(["first", "second", "third"]);
  });

  it("rejects a missing dependency before mounting any middleware", () => {
    const { manager, handlers } = createRegistry();
    manager.use(new FirstMiddleware("first", []));
    manager.use(() => undefined, { dependencies: [MissingMiddleware] });
    expect(() => {
      manager.configure();
    }).toThrow("Dependency middleware MissingMiddleware is not registered");
    expect(handlers).toHaveLength(0);
  });

  it("rejects dependency cycles", () => {
    const { manager } = createRegistry();
    manager.use(new FirstMiddleware("first", []), {
      dependencies: [SecondMiddleware],
    });
    manager.use(new SecondMiddleware("second", []), {
      dependencies: [FirstMiddleware],
    });
    expect(() => {
      manager.configure();
    }).toThrow("Circular dependency");
  });

  it("rejects late registrations and repeated configuration", () => {
    const { manager } = createRegistry();
    manager.configure();
    expect(() => manager.use(() => undefined)).toThrow("module constructor");
    expect(() => manager.useFallback(() => undefined)).toThrow(
      "module constructor",
    );
    expect(() => {
      manager.configure();
    }).toThrow("module constructor");
  });

  it("preserves promises and instance receivers", () => {
    const { manager, handlers } = createRegistry();
    const result = Promise.resolve();
    const instance = {
      result,
      use() {
        return this.result;
      },
    };
    manager.use(() => result).use(instance);
    manager.configure();
    for (const handler of handlers) {
      expect(handler({}, {}, vi.fn())).toBe(result);
    }
  });

  it("uses the adapter for regular middleware without requiring Express", () => {
    const { manager, handlers } = createRegistry("custom");
    manager.use(() => undefined);
    manager.configure();
    expect(handlers).toHaveLength(1);
  });

  it("rejects fallbacks on unsupported adapters", () => {
    const { manager } = createRegistry("fastify");
    manager.useFallback(() => undefined);
    expect(() => {
      manager.configure();
    }).toThrow("requires the Nest Express adapter");
  });

  it("restores the original adapter method and inserts fallbacks once", () => {
    const { manager, handlers, adapter } = createRegistry();
    const original = adapter.setNotFoundHandler;
    const calls: string[] = [];
    manager
      .useFallback(new FirstMiddleware("first", calls))
      .useFallback(() => calls.push("second"));
    manager.configure();
    expect(handlers).toHaveLength(0);
    adapter.use(() => calls.push("controller"));
    const notFound = () => calls.push("404");
    const interceptor = adapter.setNotFoundHandler;
    adapter.setNotFoundHandler(notFound, "api");
    expect(adapter.setNotFoundHandler).not.toBe(interceptor);
    expect(original).toHaveBeenCalledWith(notFound, "api");
    for (const handler of handlers) {
      handler({}, {}, vi.fn());
    }
    expect(calls).toEqual(["controller", "first", "second", "404"]);
  });

  it.each(["*", "/*", "/", "/{*path}"])(
    "matches the root and subpaths with %s",
    (pattern) => {
      const { manager, handlers } = createRegistry();
      const handler = vi.fn<MiddlewareFunction>();
      manager.use(handler, { include: [pattern] });
      manager.configure();
      for (const url of ["/", "/nested/route"]) {
        handlers[0]({ url }, {}, vi.fn());
      }
      expect(handler).toHaveBeenCalledTimes(2);
    },
  );

  it("matches a subtree with a trailing slash at segment boundaries", () => {
    const { manager, handlers } = createRegistry();
    const handler = vi.fn<MiddlewareFunction>();
    manager.use(handler, { include: ["/api/"] });
    manager.configure();
    for (const url of ["/api", "/api/items", "/apiary"]) {
      handlers[0]({ url }, {}, vi.fn());
    }
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("rejects unsupported version selectors instead of widening the match", () => {
    const { manager } = createRegistry();
    const route = { path: "/items", method: RequestMethod.GET, version: "1" };
    // @ts-expect-error Version constraints cannot be used on adapter routes.
    manager.use(() => undefined, { include: [route] });
    expect(() => {
      manager.configure();
    }).toThrow("cannot specify a version");
  });

  it("treats an empty include list as no matches", () => {
    const { manager, handlers } = createRegistry();
    const handler = vi.fn<MiddlewareFunction>();
    const next = vi.fn();
    manager.use(handler, { include: [] });
    manager.configure();
    handlers[0]({ url: "/" }, {}, next);
    expect(handler).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledOnce();
  });

  it("matches only the exact path for a method object, including ALL", () => {
    const { manager, handlers } = createRegistry();
    const handler = vi.fn<MiddlewareFunction>();
    manager.use(handler, {
      include: [{ path: "users/:id", method: RequestMethod.ALL }],
    });
    manager.configure();
    handlers[0]({ url: "/users/1", method: "PATCH" }, {}, vi.fn());
    handlers[0]({ url: "/users/1/files", method: "PATCH" }, {}, vi.fn());
    expect(handler).toHaveBeenCalledOnce();
  });
});
