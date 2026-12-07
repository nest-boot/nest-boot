import { ObservabilityStorageClickhouseVNext } from "@mastra/clickhouse";
import { InMemoryStore, MastraCompositeStore } from "@mastra/core/storage";
import { PostgresStore } from "@mastra/pg";
import type { ConfigService } from "@nest-boot/config";

import { resolveClickhouseConfig } from "./resolve-clickhouse-config.util.js";
import { resolvePostgresDatabaseUrl } from "./resolve-postgres-database-url.util.js";

/**
 * Builds the default Mastra storage from `MASTRA_DATABASE_URL ?? DATABASE_URL` (PostgreSQL)
 * and optional `MASTRA_CLICKHOUSE_URL` (ClickHouse vNext observability).
 * Returns `undefined` when neither a PostgreSQL URL nor ClickHouse URL is configured.
 * @param configService - Nest Boot ConfigService instance
 * @returns Default `MastraCompositeStore` instance or `undefined`
 */
export function createDefaultMastraStorage(
  configService: ConfigService,
): MastraCompositeStore | undefined {
  const connectionString = resolvePostgresDatabaseUrl(configService);
  const postgresStore = connectionString
    ? new PostgresStore({
        id: "mastra-storage",
        connectionString,
        schemaName: "mastra",
      })
    : undefined;

  const clickhouseConfig = resolveClickhouseConfig(configService);
  const clickhouseObservability = clickhouseConfig
    ? new ObservabilityStorageClickhouseVNext(clickhouseConfig)
    : undefined;

  if (postgresStore && clickhouseObservability) {
    return new MastraCompositeStore({
      id: "composite-storage",
      default: postgresStore,
      domains: {
        observability: clickhouseObservability,
      },
    });
  }

  if (postgresStore) {
    return postgresStore;
  }

  if (clickhouseObservability) {
    return new MastraCompositeStore({
      id: "composite-storage",
      default: new InMemoryStore(),
      domains: {
        observability: clickhouseObservability,
      },
    });
  }

  return undefined;
}
