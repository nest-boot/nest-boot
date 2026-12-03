import { MikroORM } from "@mikro-orm/core";
import { ReflectMetadataProvider } from "@mikro-orm/decorators/legacy";
import { PgliteDriver } from "@mikro-orm/pglite";
import {
  HealthCheckModule,
  HealthCheckRegistry,
} from "@nest-boot/health-check";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { DatabaseHealthIndicator } from "../../src/database.health-indicator.js";
import { DatabaseModule } from "../../src/index.js";
import { TestEntity } from "../entities/test.entity.js";

describe("Database health HTTP integration", () => {
  let app: INestApplication;

  afterEach(async () => {
    await app?.close();
  });

  /**
   * Returns initialized test application and its exposed dependencies.
   * @param enabled - Whether this feature is enabled.
   * @param asyncRegistration - Whether to register the module asynchronously.
   * @param connect - Whether to open the database connection.
   * @returns Initialized test application and its exposed dependencies.
   */
  async function createApp(
    enabled = true,
    asyncRegistration = false,
    connect = true,
  ) {
    const options = {
      driver: PgliteDriver,
      dbName: "memory://",
      entities: [TestEntity],
      metadataProvider: ReflectMetadataProvider,
      ...(enabled ? {} : { healthCheck: false }),
    };
    const databaseModule = asyncRegistration
      ? DatabaseModule.forRootAsync({
          driver: PgliteDriver,
          useFactory: async () => {
            await Promise.resolve();
            return options;
          },
        })
      : DatabaseModule.forRoot(options);
    const module = await Test.createTestingModule({
      imports: [databaseModule],
    })
      .setLogger({ log: vi.fn(), warn: vi.fn(), error: vi.fn() })
      .compile();
    app = module.createNestApplication();
    const orm = app.get<MikroORM<PgliteDriver>>(MikroORM);
    const connection = orm.em.getConnection();
    if (connect) {
      await orm.connect();
      // connect() creates the client while PGlite's WASM initializes in the
      // background. Healthy-response assertions need a ready test database.
      await (
        await connection.getNativeClient()
      ).waitReady;
    }
    const probe = vi.spyOn(connection, "checkConnection");
    await app.listen(0, "127.0.0.1");
    return { orm, connection, probe };
  }

  /**
   * Returns hTTP status and body returned by the health endpoint.
   * @returns HTTP status and body returned by the health endpoint.
   */
  async function health() {
    const response = await fetch(`${await app.getUrl()}/health`);
    const body: unknown = await response.json();
    return { status: response.status, body };
  }

  it.each([false, true])(
    "mounts HealthCheckModule and registers the indicator only when healthCheck is enabled: %s",
    async (enabled) => {
      const { probe } = await createApp(enabled);
      expect(probe).not.toHaveBeenCalled();
      if (enabled) {
        expect(
          app.get(DatabaseHealthIndicator, { strict: false }),
        ).toBeInstanceOf(DatabaseHealthIndicator);
        expect(
          app.get(HealthCheckRegistry, { strict: false }).healthIndicators,
        ).toHaveLength(1);
        expect(await health()).toMatchObject({
          status: 200,
          body: { details: { database: { status: "up" } } },
        });
        expect(probe).toHaveBeenCalledOnce();
      } else {
        expect(app.get(DatabaseHealthIndicator, { strict: false })).toBeNull();
        expect((await health()).status).toBe(404);
        expect(probe).not.toHaveBeenCalled();
      }
    },
    // This case also boots PGlite's WASM database on a shared CI runner.
    15_000,
  );

  it("skips connection warm-up and unmounts /health when HealthCheckModule is globally disabled", async () => {
    const module = await Test.createTestingModule({
      imports: [
        HealthCheckModule.forRoot({ enabled: false }),
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [TestEntity],
          metadataProvider: ReflectMetadataProvider,
        }),
      ],
    })
      .setLogger({ log: vi.fn(), warn: vi.fn(), error: vi.fn() })
      .compile();
    app = module.createNestApplication();
    const orm = app.get<MikroORM<PgliteDriver>>(MikroORM);
    const connection = orm.em.getConnection();
    const ensureSpy = vi.spyOn(connection, "ensureConnection");
    await app.listen(0, "127.0.0.1");

    expect(ensureSpy).not.toHaveBeenCalled();
    expect((await health()).status).toBe(404);
  });

  it("registers the asynchronously configured ORM connection", async () => {
    const { probe } = await createApp(true, true);
    expect(
      app.get(HealthCheckRegistry, { strict: false }).healthIndicators,
    ).toHaveLength(1);
    expect((await health()).status).toBe(200);
    expect(probe).toHaveBeenCalledOnce();
  });

  it("keeps lazy connection uninitialized at startup, initializes once on first probe, and stays down after close until reconnected", async () => {
    const { orm, connection } = await createApp(true, false, false);
    expect(await connection.isConnected()).toBe(false);
    expect((await health()).status).toBe(200);
    expect(await connection.isConnected()).toBe(true);
    await orm.close(true);
    const connect = vi.spyOn(connection, "connect");
    expect(await health()).toMatchObject({
      status: 503,
      body: { error: { database: { status: "down" } } },
    });
    expect(connect).not.toHaveBeenCalled();
    await orm.connect();
    await (
      await connection.getNativeClient()
    ).waitReady;
    expect((await health()).status).toBe(200);
    expect(await connection.isConnected()).toBe(true);
  });

  it.each(["orm", "client"] as const)(
    "returns 503 after closing the %s and recovers after reconnecting",
    async (target) => {
      const { orm, connection } = await createApp();
      if (target === "orm") {
        await orm.close(true);
      } else {
        const client = await connection.getNativeClient();
        await client.close();
      }
      expect(await health()).toMatchObject({
        status: 503,
        body: { error: { database: { status: "down" } } },
      });
      await orm.reconnect();
      await (
        await connection.getNativeClient()
      ).waitReady;
      expect((await health()).status).toBe(200);
    },
  );

  it("supports custom result keys and timeouts", async () => {
    await createApp();
    const indicator = app.get(DatabaseHealthIndicator, { strict: false });
    expect(await indicator.pingCheck("primary", 1000)).toMatchObject({
      primary: { status: "up" },
    });
  });

  it("bounds a stalled database query, shares it across HTTP probes, and recovers", async () => {
    const { connection, probe } = await createApp();
    const kysely = connection.getClient();
    const executeQuery = kysely.executeQuery.bind(kysely);
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const querySpy = vi
      .spyOn(kysely, "executeQuery")
      .mockImplementationOnce(async (...args) => {
        await pending;
        return await executeQuery(...args);
      });
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await health();
        expect(res).toMatchObject({
          status: 503,
          body: {
            error: {
              database: {
                status: "down",
              },
            },
          },
        });
        expect(
          "message" in
            (res.body as { error: { database: Record<string, unknown> } }).error
              .database,
        ).toBe(false);
      }
      expect(probe).toHaveBeenCalledOnce();
      expect(querySpy).toHaveBeenCalledOnce();
    } finally {
      release();
      await querySpy.mock.results[0]?.value;
      querySpy.mockRestore();
    }
    expect((await health()).status).toBe(200);
    expect(probe).toHaveBeenCalledTimes(2);
  });
});
