/// <reference lib="es2024.promise" />

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  RequestContext,
  RequestContextModule,
} from "@nest-boot/request-context";
import {
  Controller,
  Get,
  NotFoundException,
  type OnModuleInit,
} from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import type { RequestHandler } from "express";

import { configureStart } from "../../src/runtime.js";

@Controller()
class ApiController {
  @Get([
    "api",
    "api/users",
    ".well-known/jwks.json",
    "health",
    "asset-collision.txt",
  ])
  api() {
    return "nest";
  }

  @Get("projects/:id/details")
  missing() {
    throw new NotFoundException("Project does not exist");
  }
}

describe("TanStack Start on the Nest Express adapter", () => {
  let app: NestExpressApplication | undefined;
  let url: string;
  let directory: string | undefined;
  const cancelled = Promise.withResolvers<undefined>();
  const slowCancelled = Promise.withResolvers<undefined>();
  const aborted = Promise.withResolvers<undefined>();
  const gate = Promise.withResolvers<undefined>();
  const failStream = Promise.withResolvers<undefined>();

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "tanstack-start-"));
    await writeFile(join(directory, "asset.txt"), "client");
    await writeFile(join(directory, "asset-collision.txt"), "static");
    const moduleRef = await Test.createTestingModule({
      imports: [RequestContextModule],
      controllers: [ApiController],
      providers: [
        {
          provide: "late-route",
          inject: [HttpAdapterHost],
          useFactory: (host: HttpAdapterHost): OnModuleInit => ({
            onModuleInit() {
              // Adapter routes such as GraphQL can be mounted after controllers.
              host.httpAdapter.post("/graphql", (_req, res) =>
                res.send("graphql"),
              );
            },
          }),
        },
      ],
    }).compile();
    let createdApp: NestExpressApplication | undefined;
    try {
      createdApp = moduleRef.createNestApplication<NestExpressApplication>({
        rawBody: true,
      });
      app = createdApp;
      configureStart(
        app,
        {
          async fetch(request) {
            const { pathname, search } = new URL(request.url);
            if (pathname === "/url") {
              return new Response(request.url);
            }
            if (pathname === "/vary") {
              return new Response(null, {
                headers: { vary: "origin, Accept-Encoding" },
              });
            }
            if (pathname === "/early-error" || pathname === "/late-error") {
              return new Response(
                new ReadableStream({
                  async start(controller) {
                    if (pathname === "/late-error") {
                      controller.enqueue(new TextEncoder().encode("first"));
                      await failStream.promise;
                    }
                    controller.error(new NotFoundException("Render failed"));
                  },
                }),
                {
                  headers: { "set-cookie": "render=1", "x-render": "yes" },
                },
              );
            }
            if (pathname === "/stream") {
              return new Response(
                new ReadableStream({
                  async start(controller) {
                    controller.enqueue(new TextEncoder().encode("first"));
                    await gate.promise;
                    controller.enqueue(new TextEncoder().encode("last"));
                    controller.close();
                  },
                }),
              );
            }
            if (pathname === "/slow") {
              const chunk = new Uint8Array(128 * 1024);
              return new Response(
                new ReadableStream({
                  pull(controller) {
                    controller.enqueue(chunk);
                  },
                  cancel() {
                    slowCancelled.resolve(undefined);
                  },
                }),
              );
            }
            if (pathname === "/cancel") {
              request.signal.addEventListener("abort", () => {
                aborted.resolve(undefined);
              });
              return new Response(
                new ReadableStream({
                  start(controller) {
                    controller.enqueue(new Uint8Array([1]));
                  },
                  cancel() {
                    cancelled.resolve(undefined);
                  },
                }),
              );
            }
            if (pathname === "/redirect") {
              return new Response(null, {
                status: 302,
                headers: [
                  ["location", "/"],
                  ["set-cookie", "a=1"],
                  ["set-cookie", "b=2"],
                ],
              });
            }
            if (request.method === "POST") {
              return new Response(await request.text());
            }
            await Promise.resolve();
            return Response.json({
              pathname,
              search,
              id: RequestContext.id,
            });
          },
        },
        directory,
      );
      app.set("trust proxy", "loopback");
      app.use(((req, res, next) => {
        if (req.path === "/auth/session") {
          res.send("session");
          return;
        }
        res.setHeader("Set-Cookie", "nest=1");
        res.vary("Origin");
        res.vary("Accept-Language");
        next();
      }) satisfies RequestHandler);
      await createdApp.listen(0, "127.0.0.1");
      url = await createdApp.getUrl();
    } catch (error) {
      await (createdApp ?? moduleRef).close();
      if (directory) {
        await rm(directory, { recursive: true, force: true });
      }
      throw error;
    }
  });

  afterAll(async () => {
    gate.resolve(undefined);
    failStream.resolve(undefined);
    try {
      await app?.close();
    } finally {
      if (directory) {
        await rm(directory, { recursive: true, force: true });
      }
    }
  });

  it("runs controllers and late adapter routes before Start", async () => {
    for (const path of [
      "/api",
      "/api/users",
      "/.well-known/jwks.json",
      "/health",
    ]) {
      expect(await (await fetch(url + path)).text()).toBe("nest");
    }
    expect(await (await fetch(url + "/auth/session")).text()).toBe("session");
    expect(
      await (await fetch(url + "/graphql", { method: "POST" })).text(),
    ).toBe("graphql");
  });

  it("preserves a matched controller's own 404", async () => {
    const response = await fetch(url + "/projects/123/details");
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      message: "Project does not exist",
    });
  });

  it("passes unmatched paths and methods to Start without reserving namespaces", async () => {
    for (const path of ["/api/missing", "/.well-known/missing", "/graphql"]) {
      expect(await (await fetch(url + path)).json()).toMatchObject({
        pathname: path,
      });
    }
  });

  it("serves files ahead of middleware and matching controllers", async () => {
    using contexts = vi.spyOn(RequestContext, "run");
    for (const [path, expected] of [
      ["/asset.txt", "client"],
      ["/asset-collision.txt", "static"],
    ]) {
      const response = await fetch(url + path);
      expect(await response.text()).toBe(expected);
      expect(response.headers.has("set-cookie")).toBe(false);
    }
    expect(contexts).not.toHaveBeenCalled();
    const missing = await fetch(url + "/missing.txt");
    expect(contexts).toHaveBeenCalledOnce();
    expect(missing.headers.get("set-cookie")).toBe("nest=1");
    expect(await missing.json()).toMatchObject({ pathname: "/missing.txt" });
  });

  it("preserves request URLs and isolates concurrent contexts", async () => {
    await Promise.all(
      ["one", "two"].map(async (id) => {
        const result = await fetch(url + "/projects/a?x=%2F", {
          headers: { "x-request-id": id },
        });
        expect(await result.json()).toEqual({
          pathname: "/projects/a",
          search: "?x=%2F",
          id,
        });
      }),
    );
    expect(RequestContext.isActive()).toBe(false);
  });

  it("uses the Express origin behind a trusted proxy without changing the request target", async () => {
    for (const host of ["web.example.test", "web.example.test:8443"]) {
      const result = await fetch(url + "/url?x=%2F", {
        headers: {
          "x-forwarded-proto": "https, http",
          "x-forwarded-host": host + ", proxy.internal",
        },
      });
      expect(await result.text()).toBe("https://" + host + "/url?x=%2F");
    }
  });

  it("merges Vary without repeating existing fields", async () => {
    const result = await fetch(url + "/vary");
    expect(result.headers.get("vary")).toBe(
      "Origin, Accept-Language, Accept-Encoding",
    );
  });

  it("leaves early render errors and response headers to Nest", async () => {
    const result = await fetch(url + "/early-error");
    expect(result.status).toBe(404);
    expect(result.headers.getSetCookie()).toEqual(["nest=1"]);
    expect(result.headers.has("x-render")).toBe(false);
    expect(await result.json()).toMatchObject({ message: "Render failed" });
  });

  it("terminates a partial response if the renderer fails after the first chunk", async () => {
    const result = await fetch(url + "/late-error");
    if (!result.body) {
      throw new Error("Expected a streaming response");
    }
    const reader = result.body.getReader();
    expect(new TextDecoder().decode((await reader.read()).value)).toBe("first");
    failStream.resolve(undefined);
    await expect(reader.read()).rejects.toThrow();
  });

  it("preserves raw JSON and respects the Express JSON parser limit", async () => {
    const post = (body: string) =>
      fetch(url + "/_serverFn/example", {
        method: "POST",
        body,
        headers: { "content-type": "application/json" },
      });
    const body = '{ "value": 2 }';
    expect(await (await post(body)).text()).toBe(body);
    expect(
      (await post(JSON.stringify({ value: "x".repeat(128 * 1024) }))).status,
    ).toBe(413);
  });

  it.each(["fixed", "chunked"])(
    "forwards a %s upload larger than one MiB to Start intact",
    async (mode) => {
      const payload = "x".repeat(1024 * 1024 + 1);
      const body = mode === "fixed" ? payload : new Blob([payload]).stream();
      const init = {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body,
        duplex: "half",
      } as const;
      const response = await fetch(url + "/upload", init);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe(payload);
    },
  );

  it("preserves redirects and all upstream and Start cookies", async () => {
    const response = await fetch(url + "/redirect", { redirect: "manual" });
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
    expect(response.headers.getSetCookie()).toEqual(["nest=1", "a=1", "b=2"]);
    expect(await (await fetch(url, { method: "HEAD" })).text()).toBe("");
  });

  it("delivers the first chunk before rendering finishes", async () => {
    const response = await fetch(url + "/stream");
    if (!response.body) {
      throw new Error("Expected a streaming response");
    }
    const reader = response.body.getReader();
    expect(new TextDecoder().decode((await reader.read()).value)).toBe("first");
    gate.resolve(undefined);
    expect(new TextDecoder().decode((await reader.read()).value)).toBe("last");
    expect((await reader.read()).done).toBe(true);
  });

  it("aborts the Fetch request and cancels the renderer on disconnect", async () => {
    const response = await fetch(url + "/cancel");
    await response.body?.cancel();
    await Promise.all([aborted.promise, cancelled.promise]);
  }, 5000);

  it("cancels a backpressured renderer when the client stops reading", async () => {
    const response = await fetch(url + "/slow");
    await response.body?.cancel();
    await slowCancelled.promise;
  }, 5000);
});

it("provides request context outside a global prefix without prefix exclusions", async () => {
  @Controller("items")
  class ItemsController {
    @Get()
    list() {
      return "items";
    }
  }
  const ref = await Test.createTestingModule({
    controllers: [ItemsController],
    imports: [RequestContextModule],
  }).compile();
  let app: ReturnType<typeof ref.createNestApplication> | undefined;
  try {
    app = ref.createNestApplication();
    configureStart(app, {
      fetch: (request) =>
        new Response(RequestContext.id, {
          headers: { "x-request-url": request.url },
        }),
    });
    app.setGlobalPrefix("api");
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();
    expect(await (await fetch(url + "/api/items")).text()).toBe("items");
    const page = await fetch(url + "/page", {
      headers: {
        "x-request-id": "global",
        "x-forwarded-host": "ignored.example.test",
        "x-forwarded-proto": "https",
      },
    });
    expect(await page.text()).toBe("global");
    expect(page.headers.get("x-request-url")).toBe(url + "/page");
  } finally {
    await (app ?? ref).close();
  }
});
