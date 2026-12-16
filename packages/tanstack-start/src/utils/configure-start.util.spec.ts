import type { INestApplication } from "@nestjs/common";

import { configureStart } from "./configure-start.util.js";

const createHost = (type = "express") => {
  const setNotFoundHandler = vi.fn();
  const adapter = { getType: () => type, use: vi.fn(), setNotFoundHandler };
  const app = { getHttpAdapter: () => adapter, use: vi.fn() };
  return {
    app: app as unknown as INestApplication,
    adapter,
    setNotFoundHandler,
  };
};

it("rejects hosting on an unsupported adapter", () => {
  const { app } = createHost("fastify");
  expect(() => {
    configureStart(app, { fetch: () => new Response() });
  }).toThrow("requires the Nest Express adapter");
});

it("rejects a server entry without a Fetch handler before listening", () => {
  const { app } = createHost();
  expect(() => {
    configureStart(app, { fetch: null } as never);
  }).toThrow("fetch()");
});

it("mounts Start once just before Nest's 404 and restores the original method", () => {
  const { app, adapter, setNotFoundHandler } = createHost();
  const notFound = vi.fn();
  const excluded = [{ path: "/health" }];
  configureStart(
    app,
    { fetch: () => new Response() },
    { clientDirectory: false },
  );
  expect(app.use).not.toHaveBeenCalled();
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
});
