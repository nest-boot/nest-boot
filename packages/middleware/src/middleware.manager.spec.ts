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
  it("runs after every instance of each target class exactly once", () => {
    const { manager, handlers } = createRegistry();
    const calls: string[] = [];
    const first = new FirstMiddleware("first", calls);
    const second = new SecondMiddleware("second", calls);
    manager
      .use(() => calls.push("third"), {
        after: [SecondMiddleware, FirstMiddleware],
      })
      .use(second, { after: [FirstMiddleware] })
      .use(first)
      .use(new FirstMiddleware("another first", calls));
    expect(handlers).toHaveLength(0);
    manager.configure();
    for (const handler of handlers) {
      handler({}, {}, vi.fn());
    }
    expect(calls).toEqual(["first", "another first", "second", "third"]);
  });

  it("orders a function between classes and ignores absent targets", () => {
    const { manager, handlers } = createRegistry();
    const calls: string[] = [];
    manager
      .use(new SecondMiddleware("second", calls))
      .use(() => calls.push("middle"), {
        before: [SecondMiddleware, MissingMiddleware],
        after: [FirstMiddleware, MissingMiddleware],
      })
      .use(new SecondMiddleware("another second", calls))
      .use(new FirstMiddleware("first", calls));
    manager.configure();
    for (const handler of handlers) {
      handler({}, {}, vi.fn());
    }
    expect(calls).toEqual(["first", "middle", "second", "another second"]);
  });

  it("uses registration order when several handlers are ready", () => {
    const { manager, handlers } = createRegistry();
    const calls: string[] = [];
    manager
      .use(() => calls.push("last"), {
        after: [SecondMiddleware, FirstMiddleware],
      })
      .use(new FirstMiddleware("first", calls))
      .use(new SecondMiddleware("second", calls));
    manager.configure();
    for (const handler of handlers) {
      handler({}, {}, vi.fn());
    }
    expect(calls).toEqual(["first", "second", "last"]);
  });

  it("rejects contradictory hints before mounting any middleware", () => {
    const { manager, handlers } = createRegistry();
    manager.use(new FirstMiddleware("first", []), {
      before: [SecondMiddleware],
      after: [SecondMiddleware],
    });
    manager.use(new SecondMiddleware("second", []));
    expect(() => {
      manager.configure();
    }).toThrow("Circular dependency");
    expect(handlers).toHaveLength(0);
  });

  it("rejects the old option instead of silently losing ordering", () => {
    const { manager } = createRegistry();
    expect(() => {
      // @ts-expect-error The legacy option is also rejected for JavaScript callers.
      manager.use(() => undefined, { dependencies: [FirstMiddleware] });
    }).toThrow("after");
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
