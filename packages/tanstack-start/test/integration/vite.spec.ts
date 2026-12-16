import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Connect, ViteDevServer } from "vite";

import { configureDevServer } from "../../src/utils/configure-dev-server.util.js";

const startServer = async (
  main: { createApp?: () => Promise<INestApplication> },
  getPage = () => "ready",
) => {
  const httpServer = createServer();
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
        return main;
      }
      const body = getPage();
      return { default: { fetch: () => new Response(body) } };
    },
  } as unknown as ViteDevServer;
  const install = configureDevServer(server, "src/main.ts");
  install();
  await new Promise<void>((resolve) =>
    httpServer.listen(0, "127.0.0.1", resolve),
  );
  const { port } = httpServer.address() as AddressInfo;
  return {
    request: () => fetch(`http://127.0.0.1:${port}/`),
    close: () =>
      new Promise<void>((resolve) =>
        httpServer.close(() => {
          resolve();
        }),
      ),
  };
};

it("reloads the web handler independently and shares one Nest app across concurrent requests", async () => {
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
  const main: { createApp?: typeof first } = { createApp: first };
  let page = "before";
  const { request, close } = await startServer(main, () => page);
  const read = async () => await (await request()).text();
  try {
    expect(await read()).toBe("before");
    page = "after";
    expect(await read()).toBe("after");
    expect(first).toHaveBeenCalledOnce();
    expect(closed).toEqual([]);
    delete main.createApp;
    expect(await read()).toContain("export createApp()");
    expect(closed).toEqual([]);
    main.createApp = second;
    expect(await Promise.all([read(), read()])).toEqual(["after", "after"]);
    expect(second).toHaveBeenCalledOnce();
    expect(closed).toEqual(["first"]);
  } finally {
    await close();
  }
  await vi.waitFor(() => {
    expect(closed).toEqual(["first", "second"]);
  });
});

it.each(["createApp", "init"])(
  "retries a failed %s on the next request without a backend edit",
  async (stage) => {
    let available = false;
    const checkDependency = () => {
      if (!available) {
        throw new Error("Dependency unavailable");
      }
    };
    const createApp = vi.fn(async () => {
      if (stage === "createApp") {
        checkDependency();
      }
      const ref = await Test.createTestingModule({
        providers: [
          {
            provide: "dependency",
            useValue: { onModuleInit: checkDependency },
          },
        ],
      }).compile();
      return ref.createNestApplication();
    });

    const { request, close } = await startServer({ createApp });
    try {
      const failed = await request();
      expect(failed.status).toBe(500);
      expect(await failed.text()).toBe("Dependency unavailable");
      expect(createApp).toHaveBeenCalledOnce();

      available = true;
      const read = async () => await (await request()).text();
      expect(await Promise.all([read(), read()])).toEqual(["ready", "ready"]);
      expect(createApp).toHaveBeenCalledTimes(2);
    } finally {
      await close();
    }
  },
);
