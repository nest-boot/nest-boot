import type { ConfigService } from "@nest-boot/config";

import type { ResolvedRedisConnection } from "../types/resolved-redis-connection.type.js";
import { resolveRedisUrl } from "./resolve-redis-url.util.js";

/**
 * Loads Redis configuration from `ConfigService`.
 *
 * Supports `REDIS_URL` (`redis://`, `rediss://`, or `memory://`). The URL is
 * resolved into options here so all environment-driven connections use the
 * same options shape.
 * @param configService - Nest Boot ConfigService instance.
 * @param scope - Optional container scope for sharing unnamed `memory://` instances.
 * @returns Redis connection options resolved from `REDIS_URL`.
 */
export async function getRedisConfig(
  configService: ConfigService,
  scope?: object,
): Promise<ResolvedRedisConnection> {
  const redisUrl = configService.get("REDIS_URL");
  return redisUrl ? await resolveRedisUrl(redisUrl, { scope }) : {};
}
