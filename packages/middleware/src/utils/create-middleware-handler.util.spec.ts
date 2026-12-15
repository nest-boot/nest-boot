import { IncomingMessage } from "node:http";
import { Socket } from "node:net";

import { RequestMethod } from "@nestjs/common";

import type { MiddlewareOptions } from "../interfaces/index.js";
import { createMiddlewareHandler } from "./create-middleware-handler.util.js";

const request = (url: string, method = "GET") =>
  Object.assign(new IncomingMessage(new Socket()), { url, method });

describe("createMiddlewareHandler", () => {
  it("calls a function even if it also has a use method", () => {
    const router = Object.assign(vi.fn(), { use: vi.fn() });
    const handle = createMiddlewareHandler(router, { include: ["/api"] });
    handle(request("/api/items"), {}, vi.fn());
    expect(router).toHaveBeenCalledOnce();
    expect(router.use).not.toHaveBeenCalled();
  });

  it("preserves the receiver and returned promise of an instance", () => {
    const instance = {
      result: Promise.resolve(),
      use() {
        return this.result;
      },
    };
    const handle = createMiddlewareHandler(instance);
    expect(handle(request("/"), {}, vi.fn())).toBe(instance.result);
  });

  it.each<[MiddlewareOptions, string, boolean]>([
    [{ include: [] }, "/", false],
    [{ include: ["/"] }, "/nested", true],
    [{ include: ["*"] }, "/", true],
    [{ include: ["/files/{*path}"] }, "/files/a/b", true],
    [{ include: ["/api/"] }, "/api", true],
    [{ include: ["/api/"] }, "/apiary", false],
    [{ exclude: ["/internal"] }, "/internal/items", false],
    [
      { include: [{ path: "users/:id", method: RequestMethod.ALL }] },
      "/users/1",
      true,
    ],
    [
      { include: [{ path: "users/:id", method: RequestMethod.ALL }] },
      "/users/1/files",
      false,
    ],
  ])("filters %j for %s", (options, url, matches) => {
    const middleware = vi.fn();
    const next = vi.fn();
    const handle = createMiddlewareHandler(middleware, options);
    handle(
      Object.assign(request("/rewritten"), { originalUrl: url }),
      {},
      next,
    );
    expect(middleware).toHaveBeenCalledTimes(matches ? 1 : 0);
    expect(next).toHaveBeenCalledTimes(matches ? 0 : 1);
  });

  it("rejects version selectors instead of widening the match", () => {
    const route = { path: "/items", method: RequestMethod.GET, version: "1" };
    expect(() => {
      // @ts-expect-error Adapter routes use the version in the absolute path.
      createMiddlewareHandler(vi.fn(), { include: [route] });
    }).toThrow("cannot specify a version");
  });
});
