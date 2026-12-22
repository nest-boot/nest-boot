import { MikroORM } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { Test, type TestingModule } from "@nestjs/testing";

import { DatabaseModule } from "../../src/database.module.js";
import { TestEntity } from "../entities/test.entity.js";

describe("Database logs through Nest", () => {
  const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const query = "select ?::text as value";
  const params = ["O'Neil"];
  let app: TestingModule | undefined;
  let orm: MikroORM<PgliteDriver>;

  beforeAll(async () => {
    const compiled = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [TestEntity],
          debug: false,
        }),
      ],
    }).compile();
    try {
      await compiled.init();
      compiled.useLogger(logger);
      orm = compiled.get(MikroORM<PgliteDriver>);
      app = compiled;
    } catch (error) {
      await compiled.close();
      throw error;
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
    orm.config.set("debug", false);
    orm.config.set("slowQueryThreshold", 0);
  });

  afterAll(async () => {
    await app?.close();
  });

  it("keeps slow query parameters and timing when ordinary logging is off", async () => {
    await orm.em.execute(query, params);
    expect(logger.log).not.toHaveBeenCalled();
    expect(logger.warn.mock.calls[0]?.[1]).not.toHaveProperty("namespace");
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      "Slow query",
      expect.objectContaining({
        query,
        params,
        took: expect.any(Number),
        results: 1,
      }),
      "Database",
    );
  });

  it("logs ordinary queries with separate parameters in debug mode", async () => {
    orm.config.set("debug", true);
    await orm.em.execute(query, params);
    expect(logger.log.mock.calls[0]?.[1]).not.toHaveProperty("namespace");
    expect(logger.log).toHaveBeenCalledExactlyOnceWith(
      "Query",
      expect.objectContaining({ query, params }),
      "Database",
    );
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      "Slow query",
      expect.objectContaining({ query, params }),
      "Database",
    );
  });

  it("keeps ORM categories internal while preserving warning labels and severity", () => {
    const log = orm.config.getLogger();
    log.log("discovery", "Hidden");
    expect(logger.log).not.toHaveBeenCalled();

    log.warn("schema", "Schema changed", { enabled: true, label: "accounts" });
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      "Schema changed",
      { label: "accounts" },
      "Database",
    );
  });

  it("reports failed queries at error level without swallowing the error", async () => {
    orm.config.set("debug", true);
    const sql = "select 1 / ?::int";
    await expect(orm.em.execute(sql, [0])).rejects.toThrow(/division by zero/i);
    expect(logger.warn).not.toHaveBeenCalled();
    for (const message of ["Query failed", "Slow query failed"]) {
      expect(logger.error).toHaveBeenCalledWith(
        message,
        expect.objectContaining({ query: sql, params: [0] }),
        "Database",
      );
    }
  });
});

it.each([false, true])(
  "summarizes discovered entities through Nest with debug=%s",
  async (debug) => {
    const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [TestEntity],
          debug,
        }),
      ],
    })
      .setLogger(logger)
      .compile();
    try {
      const records = logger.log.mock.calls.filter(
        ([message]) => message === "Entity discovery completed",
      );
      if (!debug) {
        expect(records).toHaveLength(0);
        return;
      }
      expect(records).toEqual([
        [
          "Entity discovery completed",
          {
            entities: ["TestEntity"],
            entityCount: 1,
          },
          "Database",
        ],
      ]);
    } finally {
      await app.close();
    }
  },
);
