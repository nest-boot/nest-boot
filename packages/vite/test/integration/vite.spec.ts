/// <reference lib="es2024.promise" />

import type { INestApplication } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { createServer } from "vite";

import { nestBoot } from "../../src/index.js";
import { createViteProject } from "../fixtures/vite-project.fixture.js";

interface Main {
  createApp?: () => Promise<INestApplication>;
}

const startServer = async (loadMain: () => Main | Promise<Main>) => {
  const root = await createViteProject();
  const server = await createServer({
    root,
    configFile: false,
    plugins: [
      nestBoot(),
      {
        name: "test:entries",
        configureServer(server) {
          const load = server.ssrLoadModule.bind(server);
          server.ssrLoadModule = async (id) =>
            id.endsWith("/src/main.ts")
              ? { ...(await loadMain()) }
              : await load(id);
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

/**
 * Wraps a compiled testing module into a Nest application while tracking unclosed containers.
 * @param ref - Compiled Nest testing module.
 * @param unclosed - Set tracking containers that have not yet been closed.
 * @param configure - Optional HTTP adapter setup callback.
 * @returns Nest application ready for Vite dev server lifecycle management.
 */
async function createTrackedApp(
  ref: TestingModule,
  unclosed: Set<TestingModule>,
  configure?: (app: INestApplication) => void,
): Promise<INestApplication> {
  unclosed.add(ref);
  try {
    const app = ref.createNestApplication();
    const closeApp = app.close.bind(app);
    app.close = async () => {
      try {
        await closeApp();
      } finally {
        unclosed.delete(ref);
      }
    };
    configure?.(app);
    return app;
  } catch (error) {
    unclosed.delete(ref);
    await ref.close();
    throw error;
  }
}

it("shares one Nest app across concurrent requests", async () => {
  const closed: string[] = [];
  const unclosed = new Set<TestingModule>();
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
      return await createTrackedApp(ref, unclosed, (app) => {
        app.getHttpAdapter().get("/", (_req, res) => res.send(name));
      });
    });
  const first = factory("first");
  const second = factory("second");
  const main: { createApp?: typeof first } = { createApp: first };
  try {
    const { request, close } = await startServer(() => main);
    const read = async () => await (await request()).text();
    try {
      expect(await read()).toBe("first");
      expect(first).toHaveBeenCalledOnce();
      expect(closed).toEqual([]);
      delete main.createApp;
      expect(await read()).toContain("export createApp()");
      expect(closed).toEqual([]);
      main.createApp = second;
      expect(await Promise.all([read(), read()])).toEqual(["second", "second"]);
      expect(second).toHaveBeenCalledOnce();
      expect(closed).toEqual(["first"]);
    } finally {
      await close();
    }
    expect(closed).toEqual(["first", "second"]);
  } finally {
    await Promise.all([...unclosed].map((ref) => ref.close()));
  }
});

it("awaits asynchronous Nest shutdown before Vite restarts or closes", async () => {
  const shutdown = vi.fn();
  const unclosed = new Set<TestingModule>();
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
    return await createTrackedApp(ref, unclosed);
  };
  try {
    const { request, restart, close } = await startServer(() => ({
      createApp,
    }));
    try {
      expect((await request()).status).toBe(404);
      await restart();
      expect(shutdown).toHaveBeenCalledOnce();
      expect((await request()).status).toBe(404);
    } finally {
      await close();
    }
    expect(shutdown).toHaveBeenCalledTimes(2);
  } finally {
    await Promise.all([...unclosed].map((ref) => ref.close()));
  }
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
    const unclosed = new Set<TestingModule>();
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
      return await createTrackedApp(ref, unclosed);
    });

    try {
      const { request, close } = await startServer(() => ({ createApp }));
      try {
        const failed = await request();
        expect(failed.status).toBe(500);
        expect(await failed.text()).toContain("Dependency unavailable");
        expect(createApp).toHaveBeenCalledOnce();

        available = true;
        expect(
          (await Promise.all([request(), request()])).map((r) => r.status),
        ).toEqual([404, 404]);
        expect(createApp).toHaveBeenCalledTimes(2);
      } finally {
        await close();
      }
    } finally {
      await Promise.all([...unclosed].map((ref) => ref.close()));
    }
  },
);

it("keeps the replacement app when an earlier bootstrap fails during a reload", async () => {
  const started = Promise.withResolvers<undefined>();
  const pending = Promise.withResolvers<INestApplication>();
  const unclosed = new Set<TestingModule>();
  const first = () => {
    started.resolve(undefined);
    return pending.promise;
  };
  const replacement = vi.fn(async () => {
    const ref = await Test.createTestingModule({}).compile();
    return await createTrackedApp(ref, unclosed);
  });
  const main = { createApp: first };
  const reloaded = Promise.withResolvers<undefined>();
  try {
    const { request, close } = await startServer(() => {
      if (main.createApp === replacement) {
        reloaded.resolve(undefined);
      }
      return main;
    });
    try {
      const previous = request();
      await started.promise;
      main.createApp = replacement;
      const next = request();
      await reloaded.promise;
      // Let Vite finish installing the new bootstrap before rejecting the old one.
      await new Promise<void>((resolve) => setImmediate(resolve));
      pending.reject(new Error("Previous entry failed"));
      expect((await previous).status).toBe(500);
      expect((await next).status).toBe(404);
      expect((await request()).status).toBe(404);
      expect(replacement).toHaveBeenCalledOnce();
    } finally {
      await close();
    }
  } finally {
    await Promise.all([...unclosed].map((ref) => ref.close()));
  }
});
