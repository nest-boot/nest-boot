import { randomUUID } from "node:crypto";

import { ConfigService } from "@nest-boot/config";
import {
  type ResolvedRedisConnection,
  resolveRedisUrl,
} from "@nest-boot/redis/connection-options";
import { type ConnectionOptions, Queue as BullmqQueue } from "bullmq";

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

  const resolved: ResolvedRedisConnection = await resolveRedisUrl(url);
  const connection: ConnectionOptions = resolved;
  const options = { connection, prefix };
  const cleanup = new BullmqQueue("fixture", options);
  await cleanup.waitUntilReady();
  return {
    url,
    connection,
    prefix,
    options,
    async close() {
      const client = await cleanup.getBackend().client;
      let cursor = "0";
      do {
        const result = await client.scan(cursor, {
          MATCH: `${prefix}:*`,
          COUNT: 1000,
        });
        cursor = result[0];
        if (result[1].length) {
          await client.del(...result[1]);
        }
      } while (cursor !== "0");
      await cleanup.close();
      if ("close" in resolved && typeof resolved.close === "function") {
        await resolved.close();
      }
      await serverClose?.();
    },
  };
}
