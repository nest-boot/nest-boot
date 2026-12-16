import { RequestContext } from "./request-context.js";
import { RequestContextMiddlewareManager } from "./request-context-middleware.manager.js";

describe("RequestContextMiddlewareManager", () => {
  it("orders late dependencies and keeps the previous registration on cycles", async () => {
    const manager = new RequestContextMiddlewareManager();
    const calls: string[] = [];
    manager.use(
      "tenant",
      (_ctx, next) => {
        calls.push("tenant");
        return next();
      },
      ["database"],
    );
    manager.use("database", (_ctx, next) => {
      calls.push("database");
      return next();
    });
    expect(() => {
      manager.use("database", (_ctx, next) => next(), ["tenant"]);
    }).toThrow("Circular dependency detected");
    const ctx = new RequestContext({ type: "test" });
    await manager.execute(ctx, () => calls.push("work"));
    expect(calls).toEqual(["database", "tenant", "work"]);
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
