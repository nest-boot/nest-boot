import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { Test } from "@nestjs/testing";
import type { Connect, ViteDevServer } from "vite";

import { configureDevServer } from "../../src/utils/configure-dev-server.util.js";

it("reloads the web handler independently and shares one Nest app across concurrent requests", async () => {
  const httpServer = createServer();
  const closed: string[] = [];
  const factory = (name: string) =>
    vi.fn(async () => {
      const ref = await Test.createTestingModule({
        providers: [
          {
            provide: "lifecycle",
            useValue: { onModuleDestroy: () => closed.push(name) },
          },
        ],
      }).compile();
      return ref.createNestApplication();
    });
  const first = factory("first");
  const second = factory("second");
  let createApp: typeof first | undefined = first;
  let page = "before";
  const server = {
    httpServer,
    middlewares: {
      use(handler: Connect.NextHandleFunction) {
        httpServer.on("request", (req, res) => {
          handler(req, res, (error: Error) => {
            res.statusCode = 500;
            res.end(error.message);
          });
        });
      },
    },
    async ssrLoadModule(id: string) {
      if (id === "src/main.ts") {
        return { createApp };
      }
      const body = page;
      return { default: { fetch: () => new Response(body) } };
    },
  } as unknown as ViteDevServer;
  const install = configureDevServer(server, "src/main.ts");
  install();
  await new Promise<void>((resolve) =>
    httpServer.listen(0, "127.0.0.1", resolve),
  );
  const { port } = httpServer.address() as AddressInfo;
  const read = async () =>
    await (await fetch(`http://127.0.0.1:${port}/`)).text();
  try {
    expect(await read()).toBe("before");
    page = "after";
    expect(await read()).toBe("after");
    expect(first).toHaveBeenCalledOnce();
    expect(closed).toEqual([]);
    createApp = undefined;
    expect(await read()).toContain("export createApp()");
    expect(closed).toEqual([]);
    createApp = second;
    expect(await Promise.all([read(), read()])).toEqual(["after", "after"]);
    expect(second).toHaveBeenCalledOnce();
    expect(closed).toEqual(["first"]);
  } finally {
    await new Promise<void>((resolve) =>
      httpServer.close(() => {
        resolve();
      }),
    );
  }
  await vi.waitFor(() => {
    expect(closed).toEqual(["first", "second"]);
  });
});
