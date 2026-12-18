import { fileURLToPath } from "node:url";

import type { Options } from "@mikro-orm/core";
import type { ConfigService } from "@nest-boot/config";

import type { DriverConfig } from "../interfaces/driver-config.interface.js";
import type { HostConfig } from "../interfaces/host-config.interface.js";
import { getDriver } from "./get-driver.util.js";
import { loadDefaultConfig } from "./load-default-config.util.js";
import { loadQueryConfig } from "./load-query-config.util.js";
import { normalizeHostname } from "./normalize-hostname.util.js";

/**
 * Loads MikroORM configuration from environment variables.
 *
 * Supports `DATABASE_URL`, which is parsed into individual connection options,
 * including structured query options. The `postgresql:` and `postgres:`
 * protocols select PostgreSQL, while `file:` selects persistent PGlite and
 * `memory:` selects in-memory PGlite. Other protocol names and driver-specific
 * compatibility forms are rejected.
 * PostgreSQL supports `sslmode=disable`, `require`, `verify-ca`, and
 * `verify-full`. Modes that require a plaintext fallback are rejected because
 * one structured driver configuration cannot preserve that behavior.
 * Framework defaults are included, with metadata caching disabled.
 * @param configService - Nest Boot ConfigService instance.
 * @returns MikroORM options derived from `ConfigService`.
 */
export async function getDatabaseConfig(
  configService: ConfigService,
): Promise<DriverConfig & HostConfig & Partial<Options>> {
  const baseConfig = loadDefaultConfig(configService.isDebug);

  const databaseUrl = configService.get("DATABASE_URL");

  if (databaseUrl) {
    const url = new URL(databaseUrl);
    const driver = await getDriver(url.protocol);

    if (url.protocol === "file:" || url.protocol === "memory:") {
      return {
        ...baseConfig,
        driver,
        dbName: url.protocol === "file:" ? fileURLToPath(url) : url.href,
      };
    }

    const dbName = url.pathname.slice(1);

    return {
      ...baseConfig,
      driver,
      host: normalizeHostname(url.hostname),
      port: +url.port,
      dbName: dbName ? decodeURIComponent(dbName) : undefined,
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      ...(await loadQueryConfig(url)),
    };
  }

  return {
    ...baseConfig,
    driver: undefined,
    host: undefined,
    port: undefined,
    dbName: undefined,
    user: undefined,
    password: undefined,
  };
}
