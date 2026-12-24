import { ConfigService } from "@nest-boot/config";
import {
  HealthCheckModule,
  HealthCheckRegistry,
} from "@nest-boot/health-check";
import { RedisModule } from "@nest-boot/redis";
import type { INestApplication } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import { BaseQueue, Queue, QueueModule } from "../../src/index.js";
import { QueueHealthIndicator } from "../../src/queue.health-indicator.js";
import { createRedisFixture } from "../redis.fixture.js";

describe("Queue health HTTP integration", () => {
  let fixture: Awaited<ReturnType<typeof createRedisFixture>> | undefined;
  let app: INestApplication;

  beforeEach(() => {
    vi.stubEnv("REDIS_URL", ConfigService.get("REDIS_URL", "memory://"));
  });

  afterEach(async () => {
    await app?.close();
    await fixture?.close();
    fixture = undefined;
    vi.unstubAllEnvs();
  });

  /**
   * Returns initialized test application and its exposed dependencies.
   * @param enabled - Whether this feature is enabled.
   * @param registration - Module registration variant exercised by the test.
   * @returns Initialized test application and its exposed dependencies.
   */
  async function createApp(
    enabled = true,
    registration: "class" | "factory" = "class",
  ) {
    fixture = await createRedisFixture();
    const { connection, prefix } = fixture;
    @Queue("email")
    class EmailQueue extends BaseQueue {
      constructor() {
        super({ connection, prefix });
      }
    }
    @Queue("upload")
    class UploadQueue extends BaseQueue {
      constructor() {
        super({ connection, prefix });
      }
    }
    const queues = [EmailQueue, UploadQueue].map((queue) =>
      registration === "factory"
        ? {
            provide: queue,
            inject: [ModuleRef],
            useFactory: async (moduleRef: ModuleRef) =>
              await moduleRef.create(queue),
          }
        : queue,
    );
    const queueModule = enabled
      ? QueueModule
      : QueueModule.forRoot({ healthCheck: false });
    const module = await Test.createTestingModule({
      imports: [...(enabled ? [HealthCheckModule.forRoot()] : []), queueModule],
      providers: [
        ...queues,
        { provide: "QUEUE_ALIAS", useExisting: EmailQueue },
      ],
    })

      .setLogger({ log: vi.fn(), warn: vi.fn(), error: vi.fn() })
      .compile();
    app = module.createNestApplication();
    const email = app.get(EmailQueue);
    const upload = app.get(UploadQueue);
    await Promise.all([email.waitUntilReady(), upload.waitUntilReady()]);
    const read = vi.spyOn(email, "isPaused");
    await app.listen(0, "127.0.0.1");
    return { email, upload, read };
  }

  /**
   * Returns HTTP status and body returned by the health endpoint.
   * @returns HTTP status and body returned by the health endpoint.
   */
  async function health() {
    const response = await fetch(`${await app.getUrl()}/health`);
    const body: unknown = await response.json();
    return { status: response.status, body };
  }

  it.each([false, true])(
    "discovers and deduplicates queue providers only when healthCheck is enabled: %s",
    async (enabled) => {
      const { read } = await createApp(enabled);
      expect(read).not.toHaveBeenCalled();
      if (enabled) {
        expect(app.get(QueueHealthIndicator, { strict: false })).toBeInstanceOf(
          QueueHealthIndicator,
        );
        expect(
          app.get(HealthCheckRegistry, { strict: false }).healthIndicators,
        ).toHaveLength(2);
        expect(await health()).toMatchObject({
          status: 200,
          body: {
            details: {
              "queue.email": { status: "up", paused: false },
              "queue.upload": { status: "up" },
            },
          },
        });
        expect(read).toHaveBeenCalledOnce();
      } else {
        expect(app.get(QueueHealthIndicator, { strict: false })).toBeNull();
        expect((await health()).status).toBe(404);
        expect(read).not.toHaveBeenCalled();
      }
    },
  );

  it.each([true, false])(
    "shares the registry with Redis when queue indicators are disabled (Redis enabled: %s)",
    async (enabled) => {
      const module = await Test.createTestingModule({
        imports: [
          HealthCheckModule.forRoot(),
          QueueModule.forRootAsync({
            useFactory: () => ({ healthCheck: false }),
          }),
          RedisModule.forRootAsync({
            useFactory: () => ({ healthCheck: enabled }),
          }),
        ],
      }).compile();
      app = module.createNestApplication();
      await app.listen(0, "127.0.0.1");
      await vi.waitFor(async () => {
        const { status, body } = await health();
        expect(status).toBe(200);
        expect(body).toHaveProperty(
          "details",
          enabled ? { redis: expect.objectContaining({ status: "up" }) } : {},
        );
      });
    },
  );

  it("does not expose /health unless HealthCheckModule.forRoot() is imported", async () => {
    fixture = await createRedisFixture();
    const { connection, prefix } = fixture;
    @Queue("disabled-probe")
    class DisabledProbeQueue extends BaseQueue {
      constructor() {
        super({ connection, prefix });
      }
    }
    const module = await Test.createTestingModule({
      imports: [QueueModule],
      providers: [DisabledProbeQueue],
    })
      .setLogger({ log: vi.fn(), warn: vi.fn(), error: vi.fn() })
      .compile();
    app = module.createNestApplication();
    await app.get(DisabledProbeQueue).waitUntilReady();
    await app.listen(0, "127.0.0.1");

    expect((await health()).status).toBe(404);
  });

  it("reports pause and resume without marking a queue unhealthy or creating jobs", async () => {
    const { email, upload } = await createApp();
    await email.pause();
    expect(await health()).toMatchObject({
      status: 200,
      body: {
        details: {
          "queue.email": { status: "up", paused: true },
          "queue.upload": { status: "up", paused: false },
        },
      },
    });
    await email.resume();
    expect(await health()).toMatchObject({
      status: 200,
      body: { details: { "queue.email": { paused: false } } },
    });
    expect(await email.getJobs()).toHaveLength(0);
    expect(await upload.getJobs()).toHaveLength(0);
  });

  it("returns 503 for a closed queue while retaining healthy queue results", async () => {
    const { email } = await createApp();
    await email.close();
    expect(await health()).toMatchObject({
      status: 503,
      body: {
        error: { "queue.email": { status: "down" } },
        info: { "queue.upload": { status: "up" } },
      },
    });
  });

  it("discovers queues with factory provider registration", async () => {
    await createApp(true, "factory");
    expect(
      app.get(HealthCheckRegistry, { strict: false }).healthIndicators,
    ).toHaveLength(2);
    expect((await health()).status).toBe(200);
  });

  it("bounds stalled reads, shares each pending command, and recovers", async () => {
    const { email, read } = await createApp();
    const indicator = app.get(QueueHealthIndicator, { strict: false });
    let release!: (value: boolean) => void;
    const pending = new Promise<boolean>((resolve) => {
      release = resolve;
    });
    read.mockReturnValueOnce(pending);
    try {
      expect((await health()).status).toBe(503);
      expect(await indicator.check("queue.email", email, 10)).toMatchObject({
        "queue.email": { status: "down" },
      });
      expect(read).toHaveBeenCalledOnce();
    } finally {
      release(false);
      await pending;
    }
    await vi.waitFor(async () => {
      expect((await health()).status).toBe(200);
    });
  });
});
