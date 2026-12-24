import type { ConfigService } from "@nest-boot/config";

import type { RedisModuleOptions } from "../types/redis-module-options.type.js";
import type { ResolvedRedisConnection } from "../types/resolved-redis-connection.type.js";
import { attachOwnedMemoryRedisClose } from "./attach-owned-memory-redis-close.util.js";
import { getRedisConfig } from "./get-redis-config.util.js";
import { resolveRedisUrl } from "./resolve-redis-url.util.js";

/**
 * Resolves effective Redis options from explicit module options and `ConfigService`.
 * @param options - Explicit Redis module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @param scope - Optional container scope for sharing unnamed `memory://` instances.
 * @returns Resolved Redis module options with defaults merged.
 */
export async function resolveRedisOptions(
  options: RedisModuleOptions | undefined,
  configService: ConfigService,
  scope?: object,
): Promise<RedisModuleOptions> {
  const { healthCheck = true, url, ...redisOptions } = options ?? {};
  let baseOptions: ResolvedRedisConnection = {};

  if (url !== undefined) {
    baseOptions = await resolveRedisUrl(url, { scope });
  } else if (!redisOptions.Connector) {
    baseOptions = await getRedisConfig(configService, scope);
  }

  const resolved: RedisModuleOptions = {
    ...baseOptions,
    ...redisOptions,
    healthCheck,
  };
  attachOwnedMemoryRedisClose(resolved, baseOptions);
  return resolved;
}
