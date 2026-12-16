/// <reference lib="es2024.promise" />

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { createServer } from "vite";

import { nestBoot } from "../../src/index.js";
import { createViteProject } from "../fixtures/vite-project.fixture.js";

interface Main {
  createApp?: () => Promise<INestApplication>;
}

const startServer = async (
  loadMain: () => Main | Promise<Main>,
  getPage = () => "ready",
) => {
  const { root } = await createViteProject();
  const server = await createServer({
    root,
    configFile: false,
    plugins: [
      nestBoot(),
      {
        name: "test:entries",
        configureServer(server) {
          server.ssrLoadModule = async (id) => {
            if (id !== "virtual:tanstack-start-server-entry") {
              return await loadMain();
            }
            const body = getPage();
            return { default: { fetch: () => new Response(body) } };
          };
        },
      },
    ],
    server: { host: "127.0.0.1", port: 0, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
    logLevel: "silent",
  });
  await server.listen();
  return {
    request: () => {
      const url = server.resolvedUrls?.local[0];
      if (!url) {
        throw new Error("Vite is not listening");
      }
      return fetch(url);
    },
    restart: () => server.restart(),
    close: () => server.close(),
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
  const { request, close } = await startServer(
    () => main,
    () => page,
  );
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
  expect(closed).toEqual(["first", "second"]);
});

it("awaits asynchronous Nest shutdown before Vite restarts or closes", async () => {
  const shutdown = vi.fn();
  const createApp = async () => {
    const ref = await Test.createTestingModule({
      providers: [
        {
          provide: "lifecycle",
          useValue: {
            async onApplicationShutdown() {
              await new Promise<void>((resolve) => setImmediate(resolve));
              shutdown();
            },
          },
        },
      ],
    }).compile();
    return ref.createNestApplication();
  };
  const { request, restart, close } = await startServer(() => ({ createApp }));
  try {
    expect(await (await request()).text()).toBe("ready");
    await restart();
    expect(shutdown).toHaveBeenCalledOnce();
    expect(await (await request()).text()).toBe("ready");
  } finally {
    await close();
  }
  expect(shutdown).toHaveBeenCalledTimes(2);
});

it("does not start Nest when the entry finishes loading after Vite closes", async () => {
  const loading = Promise.withResolvers<undefined>();
  const entry = Promise.withResolvers<Main>();
  const createApp = vi.fn<NonNullable<Main["createApp"]>>();
  const { request, close } = await startServer(() => {
    loading.resolve(undefined);
    return entry.promise;
  });

  const pending = request().catch(() => undefined);
  await loading.promise;
  await close();
  entry.resolve({ createApp });
  await pending;
  await new Promise<void>((resolve) => setImmediate(resolve));
  expect(createApp).not.toHaveBeenCalled();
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

    const { request, close } = await startServer(() => ({ createApp }));
    try {
      const failed = await request();
      expect(failed.status).toBe(500);
      expect(await failed.text()).toContain("Dependency unavailable");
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
