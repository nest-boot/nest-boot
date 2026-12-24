import { ObservabilityStorageClickhouseVNext } from "@mastra/clickhouse";
import { InMemoryStore, MastraCompositeStore } from "@mastra/core/storage";
import { ObservabilityPG, PostgresStore } from "@mastra/pg";

import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import { createDefaultMastraStorage } from "./create-default-mastra-storage.util.js";
import { resolveClickhouseConfig } from "./resolve-clickhouse-config.util.js";
import { resolvePostgresDatabaseUrl } from "./resolve-postgres-database-url.util.js";

describe("createDefaultMastraStorage", () => {
  it("resolves PostgreSQL URLs with MASTRA_DATABASE_URL precedence and ignores non-PostgreSQL or invalid URLs", () => {
    expect(resolvePostgresDatabaseUrl(createConfigStub())).toBeUndefined();
    expect(
      resolvePostgresDatabaseUrl(
        createConfigStub({ DATABASE_URL: "memory://" }),
      ),
    ).toBeUndefined();
    expect(
      resolvePostgresDatabaseUrl(
        createConfigStub({ DATABASE_URL: "not-a-valid-url" }),
      ),
    ).toBeUndefined();
    expect(
      resolvePostgresDatabaseUrl(
        createConfigStub({
          MASTRA_DATABASE_URL: "memory://",
          DATABASE_URL: "postgresql://postgres:secret@localhost:5432/postgres",
        }),
      ),
    ).toBeUndefined();
    expect(
      resolvePostgresDatabaseUrl(
        createConfigStub({
          MASTRA_DATABASE_URL: "   ",
          DATABASE_URL: "postgres://postgres:secret@localhost:5432/fallback_db",
        }),
      ),
    ).toBe("postgres://postgres:secret@localhost:5432/fallback_db");
    expect(
      resolvePostgresDatabaseUrl(
        createConfigStub({
          MASTRA_DATABASE_URL:
            "  postgresql://postgres:secret@localhost:5432/mastra_dedicated  ",
          DATABASE_URL: "memory://",
        }),
      ),
    ).toBe("postgresql://postgres:secret@localhost:5432/mastra_dedicated");
  });

  it("normalizes ClickHouse HTTP/native URLs and rejects unsupported or malformed URLs", () => {
    expect(resolveClickhouseConfig(createConfigStub())).toBeUndefined();
    expect(
      resolveClickhouseConfig(
        createConfigStub({ MASTRA_CLICKHOUSE_URL: "   " }),
      ),
    ).toBeUndefined();
    expect(
      resolveClickhouseConfig(
        createConfigStub({ MASTRA_CLICKHOUSE_URL: "ftp://localhost:8123" }),
      ),
    ).toBeUndefined();
    expect(
      resolveClickhouseConfig(
        createConfigStub({ MASTRA_CLICKHOUSE_URL: "not-a-valid-url" }),
      ),
    ).toBeUndefined();

    expect(
      resolveClickhouseConfig(
        createConfigStub({
          MASTRA_CLICKHOUSE_URL:
            "clickhouse://admin:p%40ss@localhost:8123/analytics",
        }),
      ),
    ).toEqual({
      url: "http://localhost:8123/analytics",
      username: "admin",
      password: "p@ss",
    });
    expect(
      resolveClickhouseConfig(
        createConfigStub({
          MASTRA_CLICKHOUSE_URL: "clickhouses://localhost:8443/obs",
        }),
      ),
    ).toEqual({
      url: "https://localhost:8443/obs",
      username: "default",
      password: "",
    });
  });

  it("builds undefined, PostgresStore, ClickHouse-backed composite, or combined storage from ConfigService", async () => {
    expect(
      await createDefaultMastraStorage(createConfigStub()),
    ).toBeUndefined();

    const pgOnly = await createDefaultMastraStorage(
      createConfigStub({
        MASTRA_DATABASE_URL:
          "postgresql://postgres:secret@localhost:5432/mastra_dedicated",
      }),
    );
    expect(pgOnly).toBeInstanceOf(PostgresStore);
    expect(pgOnly?.id).toBe("mastra-storage");
    expect((pgOnly as PostgresStore).stores.observability).toBeInstanceOf(
      ObservabilityPG,
    );

    const pgAndCh = await createDefaultMastraStorage(
      createConfigStub({
        MASTRA_DATABASE_URL:
          "postgresql://postgres:secret@localhost:5432/mastra_dedicated",
        MASTRA_CLICKHOUSE_URL:
          "http://default:secret@localhost:8123/mastra_obs",
      }),
    );
    expect(pgAndCh).toBeInstanceOf(MastraCompositeStore);
    expect(pgAndCh?.id).toBe("composite-storage");
    expect(pgAndCh?.stores?.observability).toBeInstanceOf(
      ObservabilityStorageClickhouseVNext,
    );
    expect(pgAndCh?.stores?.memory).toBeDefined();

    const chOnly = await createDefaultMastraStorage(
      createConfigStub({
        DATABASE_URL: "memory://",
        MASTRA_CLICKHOUSE_URL:
          "http://default:secret@localhost:8123/mastra_obs",
      }),
    );
    expect(chOnly).toBeInstanceOf(MastraCompositeStore);
    expect(chOnly?.stores?.observability).toBeInstanceOf(
      ObservabilityStorageClickhouseVNext,
    );
    expect(chOnly?.stores?.memory).not.toBeInstanceOf(PostgresStore);
    expect(new InMemoryStore()).toBeInstanceOf(InMemoryStore);
  });
});
