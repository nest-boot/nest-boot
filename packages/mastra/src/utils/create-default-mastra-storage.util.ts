import { InMemoryStore, MastraCompositeStore } from "@mastra/core/storage";
import type { ConfigService } from "@nest-boot/config";

import { loadMastraPeer } from "./load-mastra-peer.util.js";
import { resolveClickhouseConfig } from "./resolve-clickhouse-config.util.js";
import { resolvePostgresDatabaseUrl } from "./resolve-postgres-database-url.util.js";

/**
 * Builds the default Mastra storage from `MASTRA_DATABASE_URL ?? DATABASE_URL` (PostgreSQL)
 * and optional `MASTRA_CLICKHOUSE_URL` (ClickHouse vNext observability).
 * Returns `undefined` when neither a PostgreSQL URL nor ClickHouse URL is configured.
 * @param configService - Nest Boot ConfigService instance
 * @returns Default `MastraCompositeStore` instance or `undefined`
 */
export async function createDefaultMastraStorage(
  configService: ConfigService,
): Promise<MastraCompositeStore | undefined> {
  const connectionString = resolvePostgresDatabaseUrl(configService);
  let postgresStore: MastraCompositeStore | undefined;
  if (connectionString) {
    const { PostgresStore } = await loadMastraPeer(
      "@mastra/pg",
      () => import("@mastra/pg"),
    );
    postgresStore = new PostgresStore({
      id: "mastra-storage",
      connectionString,
      schemaName: "mastra",
    });
  }

  const clickhouseConfig = resolveClickhouseConfig(configService);
  if (!clickhouseConfig) {
    return postgresStore;
  }
  const { ObservabilityStorageClickhouseVNext } = await loadMastraPeer(
    "@mastra/clickhouse",
    () => import("@mastra/clickhouse"),
  );
  return new MastraCompositeStore({
    id: "composite-storage",
    default: postgresStore ?? new InMemoryStore(),
    domains: {
      observability: new ObservabilityStorageClickhouseVNext(clickhouseConfig),
    },
  });
}
