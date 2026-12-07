import type { ConfigService } from "@nest-boot/config";
import type { RedisOptions } from "ioredis";

import { parseRedisUrl } from "./parse-redis-url.util.js";

/**
 * Loads Redis configuration from `ConfigService`.
 *
 * Supports `REDIS_URL`, a full Redis connection URL. The URL is parsed here
 * instead of being passed to ioredis so all environment-driven connections
 * use the same options shape.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Redis connection options parsed from `REDIS_URL`.
 */
export function getRedisConfig(configService: ConfigService): RedisOptions {
  const redisUrl = configService.get<string>("REDIS_URL");
  return redisUrl ? parseRedisUrl(redisUrl) : {};
}
