import { randomUUID } from "node:crypto";

import { ConfigService } from "@nest-boot/config";
import {
  type ResolvedRedisConnection,
  resolveRedisUrl,
} from "@nest-boot/redis/connection-options";
import { Redis } from "ioredis";

export interface RedisFixtureOptions {
  /**
   * Bind an ephemeral local loopback port when `REDIS_URL` uses `memory://`
   * so child CLI processes spawned via `runCli` can connect to the same store.
   */
  multiProcess?: boolean;
}

/**
 * Creates a unique Redis prefix, defaulting to socketless `memory://` when `REDIS_URL` is unset.
 * @param fixtureOptions - Optional multi-process transport flag.
 * @returns Connection, URL, prefix and isolated cleanup.
 */
export async function createRedisFixture(
  fixtureOptions: RedisFixtureOptions = {},
) {
  const prefix = `schedule-test-${randomUUID()}`;
  const configuredUrl = ConfigService.get("REDIS_URL", "memory://");

  let url = configuredUrl;
  let serverClose: (() => Promise<void>) | undefined;
  if (fixtureOptions.multiProcess && configuredUrl.startsWith("memory:")) {
    const { createRedisServer } = await import("js-redis-server");
    const server = await createRedisServer();
    url = `redis://${server.host}:${String(server.port)}`;
    serverClose = () => server.close();
  }

  const connection: ResolvedRedisConnection = await resolveRedisUrl(url);
  return {
    url,
    prefix,
    options: { connection, prefix },
    async close() {
      const client = new Redis(connection);
      try {
        let cursor = "0";
        do {
          const result = await client.scan(
            cursor,
            "MATCH",
            `${prefix}:*`,
            "COUNT",
            1000,
          );
          cursor = result[0];
          if (result[1].length) {
            await client.del(...result[1]);
          }
        } while (cursor !== "0");
      } finally {
        client.disconnect();
        if ("close" in connection && typeof connection.close === "function") {
          await connection.close();
        }
        await serverClose?.();
      }
    },
  };
}
