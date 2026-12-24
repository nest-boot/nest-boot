import type { ResolveRedisUrlOptions } from "../interfaces/resolve-redis-url-options.interface.js";
import type { ResolvedRedisConnection } from "../types/resolved-redis-connection.type.js";
import { createMemoryRedisConnection } from "./create-memory-redis-connection.util.js";
import { parseMemoryRedisUrl } from "./parse-memory-redis-url.util.js";
import { parseRedisUrl } from "./parse-redis-url.util.js";

/**
 * Resolves a `redis://`, `rediss://`, or `memory://` connection URL into `ioredis` options.
 * @param connectionUrl - Redis connection URL (`redis://`, `rediss://`, or `memory://`).
 * @param options - Optional container sharing scope for unnamed `memory://` URLs.
 * @returns Standard `RedisOptions` or a socketless `MemoryRedisConnection` handle.
 */
export async function resolveRedisUrl(
  connectionUrl: string,
  options?: ResolveRedisUrlOptions,
): Promise<ResolvedRedisConnection> {
  const url = new URL(connectionUrl);
  if (url.protocol === "memory:") {
    const parsed = parseMemoryRedisUrl(url);
    return await createMemoryRedisConnection({
      ...parsed,
      scope: options?.scope,
    });
  }
  return parseRedisUrl(connectionUrl);
}
