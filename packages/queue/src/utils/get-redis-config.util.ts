import type { ConfigService } from "@nest-boot/config";
import { parseRedisUrl } from "@nest-boot/redis/connection-options";
import type { ConnectionOptions } from "bullmq";

/**
 * Reads REDIS_URL from ConfigService; explicit connection options take precedence.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Redis connection options.
 */
export function getRedisConfig(
  configService: ConfigService,
): ConnectionOptions {
  const redisUrl = configService.get<string>("REDIS_URL");
  return redisUrl ? parseRedisUrl(redisUrl) : {};
}
