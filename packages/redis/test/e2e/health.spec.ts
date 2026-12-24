import { once } from "node:events";

import { ConfigService } from "@nest-boot/config";
import {
  HealthCheckModule,
  HealthCheckRegistry,
} from "@nest-boot/health-check";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Redis } from "ioredis";

import { RedisModule } from "../../src/index.js";
import { RedisHealthIndicator } from "../../src/redis.health-indicator.js";

describe("Redis health HTTP integration", () => {
  let app: INestApplication | undefined;

  beforeEach(() => {
    vi.stubEnv("REDIS_URL", ConfigService.get("REDIS_URL", "memory://"));
  });

  afterEach(async () => {
    try {
      await app?.close();
    } finally {
      app = undefined;
      vi.unstubAllEnvs();
    }
  });

  /**
   * Returns initialized test application and its exposed dependencies.
   * @param enabled - Whether this feature is enabled.
   * @param registration - Module registration variant exercised by the test.
   * @returns Initialized test application and its exposed dependencies.
   */
  async function createApp(
    enabled = true,
    registration: "default" | "sync" | "async" = "default",
  ) {
    const redisModule = !enabled
      ? RedisModule.forRoot({ db: 0, healthCheck: false })
      : registration === "sync"
        ? RedisModule.forRoot({ db: 0 })
        : registration === "async"
          ? RedisModule.forRootAsync({ useFactory: () => ({ db: 0 }) })
          : RedisModule;
    const module = await Test.createTestingModule({
      imports: [...(enabled ? [HealthCheckModule.forRoot()] : []), redisModule],
    })
      .setLogger({ log: vi.fn(), warn: vi.fn(), error: vi.fn() })
      .compile();
    let createdApp: INestApplication | undefined;
    try {
      createdApp = module.createNestApplication();
      const client = createdApp.get(Redis);
      await client.ping();
      const ping = vi.spyOn(client, "ping");
      await createdApp.listen(0, "127.0.0.1");
      app = createdApp;
      return { client, ping };
    } catch (error) {
      await (createdApp ?? module).close();
      throw error;
    }
  }

  /**
   * Returns the active test Nest application instance.
   * @returns Active Nest application.
   */
  function currentApp(): INestApplication {
    assert(app);
    return app;
  }

  /**
   * Returns hTTP status and body returned by the health endpoint.
   * @returns HTTP status and body returned by the health endpoint.
   */
  async function health() {
    const response = await fetch(`${await currentApp().getUrl()}/health`);
    const body: unknown = await response.json();
    return { status: response.status, body };
  }

  it.each([false, true])(
    "registers the Redis indicator only when healthCheck is enabled: %s",
    async (enabled) => {
      const { ping } = await createApp(enabled);
      expect(ping).not.toHaveBeenCalled();
      if (enabled) {
        expect(
          currentApp().get(RedisHealthIndicator, { strict: false }),
        ).toBeInstanceOf(RedisHealthIndicator);
        expect(
          currentApp().get(HealthCheckRegistry, { strict: false })
            .healthIndicators,
        ).toHaveLength(1);
        expect(await health()).toMatchObject({
          status: 200,
          body: { details: { redis: { status: "up" } } },
        });
        expect(ping).toHaveBeenCalledOnce();
      } else {
        expect(
          currentApp().get(RedisHealthIndicator, { strict: false }),
        ).toBeNull();
        expect((await health()).status).toBe(404);
        expect(ping).not.toHaveBeenCalled();
      }
    },
  );

  it("does not expose /health unless HealthCheckModule.forRoot() is imported", async () => {
    const module = await Test.createTestingModule({
      imports: [RedisModule],
    })
      .setLogger({ log: vi.fn(), warn: vi.fn(), error: vi.fn() })
      .compile();
    let createdApp: INestApplication | undefined;
    try {
      createdApp = module.createNestApplication();
      const client = createdApp.get(Redis);
      await client.ping();
      await createdApp.listen(0, "127.0.0.1");
      app = createdApp;
    } catch (error) {
      await (createdApp ?? module).close();
      throw error;
    }

    expect((await health()).status).toBe(404);
  });

  it("returns 503 for a disconnected client and recovers on the same connection", async () => {
    const { client, ping } = await createApp();
    const disconnected = once(client, "end");
    client.disconnect();
    await disconnected;
    try {
      expect(await health()).toMatchObject({
        status: 503,
        body: { error: { redis: { status: "down" } } },
      });
      expect(ping).not.toHaveBeenCalled();
    } finally {
      await client.connect();
    }
    expect((await health()).status).toBe(200);
  });

  it.each(["sync", "async"] as const)(
    "uses the configured Redis client with %s registration",
    async (registration) => {
      await createApp(true, registration);
      expect(
        currentApp().get(HealthCheckRegistry, { strict: false })
          .healthIndicators,
      ).toHaveLength(1);
      expect((await health()).status).toBe(200);
    },
  );

  it("bounds stalled Redis probes, shares their command, and reports recovery", async () => {
    const { client, ping } = await createApp();
    const indicator = currentApp().get(RedisHealthIndicator, { strict: false });
    // Stall only this connection so other suites can share the Redis server.
    client.stream.pause();
    try {
      expect(await health()).toMatchObject({
        status: 503,
        body: { error: { redis: { status: "down" } } },
      });
      expect(await indicator.pingCheck("redis", 10)).toMatchObject({
        redis: { status: "down" },
      });
      expect(ping).toHaveBeenCalledOnce();
    } finally {
      client.stream.resume();
    }
    await client.ping();
    expect((await health()).status).toBe(200);
  });
});
