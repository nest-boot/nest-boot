import { RequestContext } from "./request-context.js";
import { RequestContextMiddlewareManager } from "./request-context-middleware.manager.js";
import type { RequestContextMiddlewareType } from "./types/request-context-middleware-type.type.js";

describe("RequestContextMiddlewareManager", () => {
  it("orders late targets and keeps the previous registration on cycles", async () => {
    const manager = new RequestContextMiddlewareManager();
    const calls: string[] = [];
    manager.use(
      "tenant",
      (_ctx, next) => {
        calls.push("tenant");
        return next();
      },
      { after: ["database"] },
    );
    manager.use("database", (_ctx, next) => {
      calls.push("database");
      return next();
    });
    expect(() => {
      manager.use("database", (_ctx, next) => next(), { after: ["tenant"] });
    }).toThrow("Circular dependency detected");
    const ctx = new RequestContext({ type: "test" });
    await manager.execute(ctx, () => calls.push("work"));
    expect(calls).toEqual(["database", "tenant", "work"]);
  });

  it("applies both hints as targets appear and removes stale edges on replacement", async () => {
    const manager = new RequestContextMiddlewareManager();
    const ctx = new RequestContext({ type: "test" });
    const calls: string[] = [];
    const record =
      (name: string): RequestContextMiddlewareType =>
      (_ctx, next) => {
        calls.push(name);
        return next();
      };
    manager.use("database", record("database"));
    manager.use("session", record("session"), {
      before: ["database", "optional"],
      after: ["logger"],
    });
    await manager.execute(ctx, () => calls.push("work"));
    manager.use("logger", record("logger"));
    await manager.execute(ctx, () => calls.push("work"));
    manager.use("session", record("replacement"), { after: ["database"] });
    await manager.execute(ctx, () => calls.push("work"));
    expect(calls).toEqual([
      "session",
      "database",
      "work",
      "logger",
      "session",
      "database",
      "work",
      "database",
      "replacement",
      "logger",
      "work",
    ]);
  });

  it("rejects a cycle closed by a late target and retains the working stack", async () => {
    const manager = new RequestContextMiddlewareManager();
    const calls: string[] = [];
    manager.use(
      "a",
      (_ctx, next) => {
        calls.push("a");
        return next();
      },
      { before: ["b"] },
    );
    expect(() => {
      manager.use("b", (_ctx, next) => next(), { before: ["a"] });
    }).toThrow("Circular dependency");
    await manager.execute(new RequestContext({ type: "test" }), () =>
      calls.push("work"),
    );
    expect(calls).toEqual(["a", "work"]);
  });

  it("rejects a bare name array instead of silently losing ordering", () => {
    const manager = new RequestContextMiddlewareManager();
    expect(() => {
      // @ts-expect-error The legacy argument is also rejected for JavaScript callers.
      manager.use("tenant", (_ctx, next) => next(), ["database"]);
    }).toThrow("after");
  });

  it("replaces same-name registrations and releases them on shutdown", async () => {
    const manager = new RequestContextMiddlewareManager();
    const ctx = new RequestContext({ type: "test" });
    const calls: string[] = [];
    for (const version of ["old", "new"]) {
      manager.use("probe", (_ctx, next) => {
        calls.push(version);
        return next();
      });
    }
    await manager.execute(ctx, () => calls.push("before"));
    manager.onApplicationShutdown();
    await manager.execute(ctx, () => calls.push("after"));
    expect(calls).toEqual(["new", "before", "after"]);
  });
});
