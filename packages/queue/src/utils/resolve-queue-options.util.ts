import type { ConfigService } from "@nest-boot/config";
import {
  type ResolvedRedisConnection,
  resolveRedisUrl,
} from "@nest-boot/redis/connection-options";

import type { QueueOptions } from "../interfaces/queue-options.interface.js";
import { OWNED_MEMORY_REDIS_CLOSE } from "../queue.constants.js";
import type { QueueModuleOptions } from "../types/queue-module-options.type.js";
import { getRedisConfig } from "./get-redis-config.util.js";

/**
 * Resolves effective root queue options from explicit `QueueModule` options and `ConfigService`.
 * @param options - Explicit root queue options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @param scope - Optional container scope for sharing unnamed `memory://` instances.
 * @returns Resolved root queue options with module-only flags stripped.
 */
export async function resolveQueueOptions(
  options: QueueModuleOptions | undefined,
  configService: ConfigService,
  scope?: object,
): Promise<QueueOptions> {
  const queueOptions = { ...options };
  delete queueOptions.healthCheck;
  delete queueOptions.url;

  const envPrefix = configService.get("QUEUE_PREFIX")?.trim();
  const prefix =
    options?.prefix ??
    (envPrefix !== undefined && envPrefix !== "" ? envPrefix : undefined);

  let ownedConnection: ResolvedRedisConnection | undefined;
  let connection = options?.connection;
  if (connection === undefined) {
    ownedConnection =
      options?.url !== undefined
        ? await resolveRedisUrl(options.url, { scope })
        : await getRedisConfig(configService, scope);
    connection = ownedConnection;
  }

  const resolved: QueueOptions = {
    ...queueOptions,
    ...(prefix !== undefined ? { prefix } : {}),
    connection,
  };

  if (
    ownedConnection &&
    "close" in ownedConnection &&
    typeof ownedConnection.close === "function"
  ) {
    Object.defineProperty(resolved, OWNED_MEMORY_REDIS_CLOSE, {
      value: ownedConnection.close,
      enumerable: false,
      configurable: true,
    });
  }

  return resolved;
}
