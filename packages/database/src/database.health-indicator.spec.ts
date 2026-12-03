import type { MikroORM } from "@mikro-orm/core";
import { HealthCheckRegistry } from "@nest-boot/health-check";
import type { ModuleRef } from "@nestjs/core";

import { DatabaseHealthIndicator } from "./database.health-indicator.js";

describe("DatabaseHealthIndicator", () => {
  /**
   * Returns test setup and its mocked dependencies.
   * @param registry - Registry that owns the configured entries.
   * @returns Test setup and its mocked dependencies.
   */
  function setup(registry?: HealthCheckRegistry) {
    const connection = {
      connected: false,
      ensureConnection: vi.fn(async () => {
        await Promise.resolve();
        connection.connected = true;
      }),
      close: vi.fn(async () => {
        await Promise.resolve();
        connection.connected = false;
      }),
      checkConnection: vi.fn<MikroORM["checkConnection"]>(() =>
        Promise.resolve({ ok: true }),
      ),
    };
    const orm = {
      em: { getConnection: () => connection },
      checkConnection: connection.checkConnection,
    } as unknown as MikroORM;
    const indicator = new DatabaseHealthIndicator(
      orm,
      registry ? ({ get: () => registry } as unknown as ModuleRef) : undefined,
    );
    const ping = vi.spyOn(indicator, "pingCheck");
    return { connection, indicator, ping };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /**
   * Returns result of the registered health indicator.
   * @param registry - Registry that owns the configured entries.
   * @returns Result of the registered health indicator.
   */
  async function check(registry: HealthCheckRegistry) {
    const results = await Promise.all(
      registry.healthIndicators.map((indicator) =>
        Promise.resolve(
          typeof indicator === "function" ? indicator() : indicator,
        ),
      ),
    );
    return results[0];
  }

  it("registers a deferred check without touching the connection at startup and initializes once on first probe", async () => {
    const registry = new HealthCheckRegistry();
    const { connection, indicator, ping } = setup(registry);
    indicator.onModuleInit();

    expect(registry.healthIndicators).toHaveLength(1);
    expect(connection.ensureConnection).not.toHaveBeenCalled();
    expect(connection.checkConnection).not.toHaveBeenCalled();

    expect(await check(registry)).toMatchObject({ database: { status: "up" } });
    expect(ping).toHaveBeenCalledWith();
    expect(connection.ensureConnection).toHaveBeenCalledOnce();
    expect(connection.checkConnection).toHaveBeenCalledOnce();
  });

  it("awaits PGlite waitReady on first lazy probe initialization", async () => {
    const registry = new HealthCheckRegistry();
    let ready = false;
    const waitReady = Promise.resolve().then(() => {
      ready = true;
    });
    class PgliteConnection {
      connected = false;
      ensureConnection = vi.fn(async () => {
        await Promise.resolve();
        this.connected = true;
      });
      getNativeClient = vi.fn(() => Promise.resolve({ waitReady }));
      checkConnection = vi.fn<MikroORM["checkConnection"]>(() =>
        Promise.resolve({ ok: true }),
      );
    }
    const connection = new PgliteConnection();
    const orm = {
      em: { getConnection: () => connection },
      checkConnection: connection.checkConnection,
    } as unknown as MikroORM;
    const indicator = new DatabaseHealthIndicator(orm, {
      get: () => registry,
    } as unknown as ModuleRef);

    indicator.onModuleInit();
    expect(connection.ensureConnection).not.toHaveBeenCalled();

    expect(await check(registry)).toMatchObject({ database: { status: "up" } });
    expect(connection.ensureConnection).toHaveBeenCalledOnce();
    expect(connection.getNativeClient).toHaveBeenCalledOnce();
    expect(ready).toBe(true);
  });

  it("does not enable health checks without HealthCheckModule", () => {
    const { connection, indicator, ping } = setup();
    indicator.onModuleInit();
    expect(connection.checkConnection).not.toHaveBeenCalled();
    expect(ping).not.toHaveBeenCalled();
    expect(connection.ensureConnection).not.toHaveBeenCalled();
  });

  it("reports cold-start initialization failure as down without crashing startup and recovers on later probes", async () => {
    const registry = new HealthCheckRegistry();
    const { connection, indicator } = setup(registry);
    indicator.onModuleInit();

    connection.ensureConnection.mockRejectedValueOnce(
      new Error("postgres://secret@internal:5432 ECONNREFUSED"),
    );
    const failed = await check(registry);
    expect(failed).toEqual({
      database: {
        status: "down",
        responseTime: expect.any(Number) as number,
      },
    });
    expect("message" in failed.database).toBe(false);
    expect(connection.checkConnection).not.toHaveBeenCalled();

    expect(await check(registry)).toMatchObject({ database: { status: "up" } });
    expect(connection.ensureConnection).toHaveBeenCalledTimes(2);
    expect(connection.checkConnection).toHaveBeenCalledOnce();
  });

  it("restores target dbName and retries initialization after auto-create fails on management database", async () => {
    const registry = new HealthCheckRegistry();
    const state = { dbName: "app_db", connected: false };
    const schemaGenerator = { lastEnsuredDatabase: undefined as unknown };
    const connection = {
      get connected() {
        return state.connected;
      },
      set connected(value: boolean) {
        state.connected = value;
      },
      ensureConnection: vi.fn<() => Promise<void>>(),
      close: vi.fn(async () => {
        await Promise.resolve();
        state.connected = false;
      }),
      checkConnection: vi.fn<MikroORM["checkConnection"]>(() =>
        Promise.resolve(
          state.connected
            ? { ok: true }
            : { ok: false, reason: "Connection not established" },
        ),
      ),
    };
    const driver = {
      reconnect: vi.fn(async () => {
        await connection.close();
        connection.connected = true;
      }),
    };
    let shouldFailCreate = true;
    connection.ensureConnection.mockImplementation(async () => {
      schemaGenerator.lastEnsuredDatabase = state.dbName;
      state.dbName = "postgres";
      await driver.reconnect();
      if (shouldFailCreate) {
        throw new Error("permission denied to create database");
      }
      state.dbName = "app_db";
      await driver.reconnect();
    });
    const orm = {
      driver,
      config: {
        get: (key: string) => (key === "dbName" ? state.dbName : undefined),
        set: (key: string, value: unknown) => {
          if (key === "dbName" && typeof value === "string") {
            state.dbName = value;
          }
        },
        getExtension: (name: string) =>
          name === "@mikro-orm/schema-generator" ? schemaGenerator : undefined,
      },
      em: { getConnection: () => connection },
      close: vi.fn(async () => {
        await connection.close();
      }),
      checkConnection: connection.checkConnection,
    } as unknown as MikroORM;

    const indicator = new DatabaseHealthIndicator(orm, {
      get: () => registry,
    } as unknown as ModuleRef);
    indicator.onModuleInit();

    expect(await check(registry)).toMatchObject({
      database: { status: "down" },
    });
    expect(state.dbName).toBe("app_db");
    expect(schemaGenerator.lastEnsuredDatabase).toBeUndefined();
    expect(connection.connected).toBe(false);

    // Still failing: must NOT report 200 against the management database.
    expect(await check(registry)).toMatchObject({
      database: { status: "down" },
    });
    expect(state.dbName).toBe("app_db");
    expect(connection.connected).toBe(false);

    shouldFailCreate = false;
    expect(await check(registry)).toMatchObject({
      database: { status: "up" },
    });
    expect(state.dbName).toBe("app_db");
    expect(connection.connected).toBe(true);
  });

  it("disposes a late-initialized client and skips checkConnection when closed during pending first probe", async () => {
    const registry = new HealthCheckRegistry();
    const { connection, indicator, ping } = setup(registry);
    const closeSpy = connection.close;
    indicator.onModuleInit();

    const pingCheck =
      DatabaseHealthIndicator.prototype.pingCheck.bind(indicator);
    ping.mockImplementation((key) => pingCheck(key, 10));

    let resolveInit!: () => void;
    const pendingInit = new Promise<void>((resolve) => {
      resolveInit = () => {
        connection.connected = true;
        resolve();
      };
    });
    connection.ensureConnection.mockReturnValueOnce(pendingInit);

    // First probe times out while ensureConnection is still pending.
    expect(await check(registry)).toMatchObject({
      database: { status: "down" },
    });
    expect(connection.ensureConnection).toHaveBeenCalledOnce();

    // Shutdown/close happens before ensureConnection settles.
    await connection.close();
    expect(closeSpy).toHaveBeenCalledOnce();

    // Late async client creation finishes after close().
    resolveInit();
    await vi.waitFor(() => {
      expect(closeSpy).toHaveBeenCalledTimes(2);
    });
    expect(connection.connected).toBe(false);
    expect(connection.checkConnection).not.toHaveBeenCalled();

    // Subsequent probes stay down without re-running ensureConnection.
    ping.mockRestore();
    connection.checkConnection.mockResolvedValue({
      ok: false,
      reason: "Connection not established",
    });
    expect(await check(registry)).toMatchObject({
      database: { status: "down" },
    });
    expect(connection.ensureConnection).toHaveBeenCalledOnce();
  });

  it("does not reconnect a closed connection after initialization or explicit close()", async () => {
    const registry = new HealthCheckRegistry();
    const { connection, indicator } = setup(registry);
    indicator.onModuleInit();

    expect(await check(registry)).toMatchObject({ database: { status: "up" } });
    expect(connection.ensureConnection).toHaveBeenCalledOnce();

    await connection.close();
    connection.checkConnection.mockResolvedValue({
      ok: false,
      reason: "Connection not established",
    });

    const downResult = await check(registry);
    expect(downResult).toMatchObject({ database: { status: "down" } });
    expect("message" in downResult.database).toBe(false);
    expect(await check(registry)).toMatchObject({
      database: { status: "down" },
    });
    expect(connection.ensureConnection).toHaveBeenCalledOnce();

    connection.checkConnection.mockResolvedValue({ ok: true });
    expect(await check(registry)).toMatchObject({ database: { status: "up" } });
    expect(connection.ensureConnection).toHaveBeenCalledOnce();
  });

  it("reports down during application shutdown without initializing connections", async () => {
    const registry = new HealthCheckRegistry();
    const { connection, indicator } = setup(registry);
    indicator.onModuleInit();
    indicator.beforeApplicationShutdown();

    expect(await check(registry)).toMatchObject({
      database: { status: "down" },
    });
    expect(connection.ensureConnection).not.toHaveBeenCalled();
    expect(connection.checkConnection).not.toHaveBeenCalled();
  });

  it("handles a rejected check and retries after it settles", async () => {
    const registry = new HealthCheckRegistry();
    const { connection, indicator } = setup(registry);
    indicator.onModuleInit();
    connection.checkConnection.mockRejectedValueOnce(
      new Error("connection lost"),
    );
    const failed = await check(registry);
    expect(failed).toMatchObject({
      database: { status: "down" },
    });
    expect("message" in failed.database).toBe(false);
    expect(await check(registry)).toMatchObject({ database: { status: "up" } });
  });

  it("supports a custom result key without requiring automatic registration", async () => {
    const { connection, indicator } = setup();
    connection.connected = true;
    expect(await indicator.pingCheck("primary", 100)).toMatchObject({
      primary: { status: "up" },
    });
    expect(connection.ensureConnection).not.toHaveBeenCalled();
    expect(connection.checkConnection).toHaveBeenCalledOnce();
  });

  it("shares a pending connection probe across concurrent requests", async () => {
    const registry = new HealthCheckRegistry();
    const { connection, indicator } = setup(registry);
    indicator.onModuleInit();
    let complete!: (
      value: Awaited<ReturnType<MikroORM["checkConnection"]>>,
    ) => void;
    const pending = new Promise<
      Awaited<ReturnType<MikroORM["checkConnection"]>>
    >((resolve) => {
      complete = resolve;
    });
    connection.checkConnection.mockReturnValueOnce(pending);
    const first = check(registry);
    const second = check(registry);
    try {
      await vi.waitFor(() => {
        expect(connection.checkConnection).toHaveBeenCalledOnce();
      });
    } finally {
      complete({ ok: true });
    }
    expect(await first).toMatchObject({ database: { status: "up" } });
    expect(await second).toMatchObject({ database: { status: "up" } });
  });

  it.each(["resolve", "reject"] as const)(
    "reuses a timed-out probe and retries after it eventually %ss",
    async (settlement) => {
      const registry = new HealthCheckRegistry();
      const { connection, indicator, ping } = setup(registry);
      indicator.onModuleInit();
      const pingCheck =
        DatabaseHealthIndicator.prototype.pingCheck.bind(indicator);
      ping.mockImplementation((key) => pingCheck(key, 10));
      let complete!: (
        value: Awaited<ReturnType<MikroORM["checkConnection"]>>,
      ) => void;
      let reject!: (reason: Error) => void;
      const pending = new Promise<
        Awaited<ReturnType<MikroORM["checkConnection"]>>
      >((resolve, fail) => {
        complete = resolve;
        reject = fail;
      });
      connection.checkConnection.mockReturnValueOnce(pending);
      try {
        for (let attempt = 0; attempt < 3; attempt++) {
          const res = await check(registry);
          expect(res).toMatchObject({
            database: { status: "down" },
          });
          expect("message" in res.database).toBe(false);
        }
        expect(connection.checkConnection).toHaveBeenCalledOnce();
      } finally {
        if (settlement === "resolve") {
          complete({ ok: true });
        } else {
          reject(new Error("late failure"));
        }
        await pending.catch(() => undefined);
        ping.mockRestore();
      }
      expect(await check(registry)).toMatchObject({
        database: { status: "up" },
      });
      expect(connection.checkConnection).toHaveBeenCalledTimes(2);
    },
  );
});
