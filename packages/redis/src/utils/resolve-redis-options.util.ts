import type { ConfigService } from "@nest-boot/config";

import type { RedisModuleOptions } from "../types/redis-module-options.type.js";
import { getRedisConfig } from "./get-redis-config.util.js";

/**
 * Resolves effective Redis options from explicit module options and `ConfigService`.
 * @param options - Explicit Redis module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Resolved Redis module options with defaults merged.
 */
export function resolveRedisOptions(
  options: RedisModuleOptions | undefined,
  configService: ConfigService,
): RedisModuleOptions {
  const { healthCheck = true, ...redisOptions } = options ?? {};
  return {
    ...getRedisConfig(configService),
    ...redisOptions,
    healthCheck,
  };
}
