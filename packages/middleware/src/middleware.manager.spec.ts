import type { NestMiddleware } from "@nestjs/common";
import type { HttpAdapterHost } from "@nestjs/core";

import { MiddlewareManager } from "./middleware.manager.js";
import type { MiddlewareFunction } from "./types/index.js";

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

const createRegistry = () => {
  const handlers: MiddlewareFunction[] = [];
  const adapter = {
    use: (handler: MiddlewareFunction) => handlers.push(handler),
  };
  const manager = new MiddlewareManager({
    httpAdapter: adapter,
  } as unknown as HttpAdapterHost);
  return { manager, handlers };
};

describe("MiddlewareManager", () => {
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
      .use(first)
      .use(new FirstMiddleware("another first", calls));
    expect(handlers).toHaveLength(0);
    manager.configure();
    for (const handler of handlers) {
      handler({}, {}, vi.fn());
    }
    expect(calls).toEqual(["first", "another first", "second", "third"]);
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
    expect(() => {
      manager.configure();
    }).toThrow("module constructor");
  });

  it("compiles every route before mounting any handlers", () => {
    const { manager, handlers } = createRegistry();
    manager.use(() => undefined).use(() => undefined, { include: ["/bad/:"] });
    expect(() => {
      manager.configure();
    }).toThrow(TypeError);
    expect(handlers).toHaveLength(0);
  });
});
