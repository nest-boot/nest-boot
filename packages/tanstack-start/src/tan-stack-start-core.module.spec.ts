import type { HttpAdapterHost } from "@nestjs/core";

import type { TanStackStartMiddleware } from "./middlewares/tan-stack-start.middleware.js";
import { TanStackStartCoreModule } from "./tan-stack-start-core.module.js";

const createHost = (type: string, enabled = true) => {
  const setNotFoundHandler = vi.fn();
  const adapter = {
    getType: () => type,
    use: vi.fn(),
    setNotFoundHandler,
  };
  const middleware = { enabled, use: vi.fn() };
  const host = new TanStackStartCoreModule(
    { httpAdapter: adapter } as unknown as HttpAdapterHost,
    middleware as unknown as TanStackStartMiddleware,
  );
  return { host, adapter, middleware, setNotFoundHandler };
};

it("leaves the adapter untouched for a static import", () => {
  const { host, adapter, setNotFoundHandler } = createHost("fastify", false);
  host.configure();
  expect(adapter.setNotFoundHandler).toBe(setNotFoundHandler);
  expect(adapter.use).not.toHaveBeenCalled();
});

it("rejects hosting on an unsupported adapter", () => {
  const { host } = createHost("fastify");
  expect(() => {
    host.configure();
  }).toThrow("requires the Nest Express adapter");
});

it("mounts Start once just before Nest's 404 and restores the original method", () => {
  const { host, adapter, middleware, setNotFoundHandler } =
    createHost("express");
  const notFound = vi.fn();
  const excluded = [{ path: "/health" }];
  host.configure();
  expect(adapter.use).not.toHaveBeenCalled();

  adapter.setNotFoundHandler(notFound, "api", excluded);
  expect(adapter.setNotFoundHandler).toBe(setNotFoundHandler);
  expect(adapter.use).toHaveBeenCalledBefore(setNotFoundHandler);
  expect(setNotFoundHandler).toHaveBeenCalledExactlyOnceWith(
    notFound,
    "api",
    excluded,
  );
  expect(setNotFoundHandler.mock.contexts[0]).toBe(adapter);

  adapter.setNotFoundHandler(notFound, "other");
  expect(adapter.use).toHaveBeenCalledOnce();
  const [handler] = adapter.use.mock.calls[0] as [() => void];
  handler();
  expect(middleware.use.mock.contexts[0]).toBe(middleware);
});
