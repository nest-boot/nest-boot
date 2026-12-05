import { ObservabilityStorageClickhouseVNext } from "@mastra/clickhouse";
import { InMemoryStore, MastraCompositeStore } from "@mastra/core/storage";
import { ObservabilityPG, PostgresStore } from "@mastra/pg";

import { createDefaultMastraStorage } from "./create-default-mastra-storage.util.js";
import { resolveClickhouseConfig } from "./resolve-clickhouse-config.util.js";
import { resolvePostgresDatabaseUrl } from "./resolve-postgres-database-url.util.js";

describe("createDefaultMastraStorage", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", undefined);
    vi.stubEnv("MASTRA_DATABASE_URL", undefined);
    vi.stubEnv("MASTRA_CLICKHOUSE_URL", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("resolves PostgreSQL URLs with MASTRA_DATABASE_URL precedence and ignores non-PostgreSQL or invalid URLs", () => {
    expect(resolvePostgresDatabaseUrl(undefined, undefined)).toBeUndefined();
    expect(resolvePostgresDatabaseUrl(undefined, "memory://")).toBeUndefined();
    expect(
      resolvePostgresDatabaseUrl(undefined, "not-a-valid-url"),
    ).toBeUndefined();
    expect(
      resolvePostgresDatabaseUrl(
        "memory://",
        "postgresql://postgres:secret@localhost:5432/postgres",
      ),
    ).toBeUndefined();
    expect(
      resolvePostgresDatabaseUrl(
        "   ",
        "postgres://postgres:secret@localhost:5432/fallback_db",
      ),
    ).toBe("postgres://postgres:secret@localhost:5432/fallback_db");
    expect(
      resolvePostgresDatabaseUrl(
        "  postgresql://postgres:secret@localhost:5432/mastra_dedicated  ",
        "memory://",
      ),
    ).toBe("postgresql://postgres:secret@localhost:5432/mastra_dedicated");
  });

  it("normalizes ClickHouse HTTP/native URLs and rejects unsupported or malformed URLs", () => {
    expect(resolveClickhouseConfig(undefined)).toBeUndefined();
    expect(resolveClickhouseConfig("   ")).toBeUndefined();
    expect(resolveClickhouseConfig("ftp://localhost:8123")).toBeUndefined();
    expect(resolveClickhouseConfig("not-a-valid-url")).toBeUndefined();

    expect(
      resolveClickhouseConfig(
        "clickhouse://admin:p%40ss@localhost:8123/analytics",
      ),
    ).toEqual({
      url: "http://localhost:8123/analytics",
      username: "admin",
      password: "p@ss",
    });
    expect(resolveClickhouseConfig("clickhouses://localhost:8443/obs")).toEqual(
      {
        url: "https://localhost:8443/obs",
        username: "default",
        password: "",
      },
    );
  });

  it("builds undefined, PostgresStore, ClickHouse-backed composite, or combined storage from env vars", () => {
    expect(createDefaultMastraStorage()).toBeUndefined();

    vi.stubEnv(
      "MASTRA_DATABASE_URL",
      "postgresql://postgres:secret@localhost:5432/mastra_dedicated",
    );
    const pgOnly = createDefaultMastraStorage();
    expect(pgOnly).toBeInstanceOf(PostgresStore);
    expect(pgOnly?.id).toBe("mastra-storage");
    expect((pgOnly as PostgresStore).stores.observability).toBeInstanceOf(
      ObservabilityPG,
    );

    vi.stubEnv(
      "MASTRA_CLICKHOUSE_URL",
      "http://default:secret@localhost:8123/mastra_obs",
    );
    const pgAndCh = createDefaultMastraStorage();
    expect(pgAndCh).toBeInstanceOf(MastraCompositeStore);
    expect(pgAndCh?.id).toBe("composite-storage");
    expect(pgAndCh?.stores?.observability).toBeInstanceOf(
      ObservabilityStorageClickhouseVNext,
    );
    expect(pgAndCh?.stores?.memory).toBeDefined();

    vi.stubEnv("MASTRA_DATABASE_URL", undefined);
    vi.stubEnv("DATABASE_URL", "memory://");
    const chOnly = createDefaultMastraStorage();
    expect(chOnly).toBeInstanceOf(MastraCompositeStore);
    expect(chOnly?.stores?.observability).toBeInstanceOf(
      ObservabilityStorageClickhouseVNext,
    );
    expect(chOnly?.stores?.memory).not.toBeInstanceOf(PostgresStore);
    expect(new InMemoryStore()).toBeInstanceOf(InMemoryStore);
  });
});
