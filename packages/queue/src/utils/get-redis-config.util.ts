import type { ConfigService } from "@nest-boot/config";
import {
  type ResolvedRedisConnection,
  resolveRedisUrl,
} from "@nest-boot/redis/connection-options";

/**
 * Reads REDIS_URL from ConfigService; explicit connection options take precedence.
 * @param configService - Nest Boot ConfigService instance.
 * @param scope - Optional container scope for sharing unnamed `memory://` instances.
 * @returns Redis connection options.
 */
export async function getRedisConfig(
  configService: ConfigService,
  scope?: object,
): Promise<ResolvedRedisConnection> {
  const redisUrl = configService.get("REDIS_URL");
  return redisUrl ? await resolveRedisUrl(redisUrl, { scope }) : {};
}
