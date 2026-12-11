import type { MiddlewareManager } from "@nest-boot/middleware";
import type { Request, Response } from "express";

import { RequestContext } from "./request-context.js";
import { RequestContextMiddleware } from "./request-context.middleware.js";
import { RequestContextModule } from "./request-context.module.js";

describe("RequestContextModule and RequestContextMiddleware", () => {
  it("registers RequestContextMiddleware across all routes without global exclusions", () => {
    const forRoutes = vi.fn();
    const disableGlobalExcludeRoutes = vi.fn(() => ({ forRoutes }));
    const apply = vi.fn(() => ({ disableGlobalExcludeRoutes }));
    const middleware = new RequestContextMiddleware();

    new RequestContextModule(
      { apply } as unknown as MiddlewareManager,
      middleware,
    );

    expect(apply).toHaveBeenCalledExactlyOnceWith(middleware);
    expect(disableGlobalExcludeRoutes).toHaveBeenCalledOnce();
    expect(forRoutes).toHaveBeenCalledExactlyOnceWith("/{*path}");
  });

  it("reuses an already-active RequestContext without creating a nested HTTP context", async () => {
    const middleware = new RequestContextMiddleware();
    const next = vi.fn();

    await RequestContext.run(
      async (active) => {
        await middleware.use({} as Request, {} as Response, next);
        expect(RequestContext.current()).toBe(active);
      },
      { id: "existing-id", type: "http" },
    );

    expect(next).toHaveBeenCalledOnce();
  });
});
