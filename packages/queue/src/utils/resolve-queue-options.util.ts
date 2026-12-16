import type { ConfigService } from "@nest-boot/config";

import type { QueueOptions } from "../interfaces/queue-options.interface.js";
import type { QueueModuleOptions } from "../types/queue-module-options.type.js";
import { getRedisConfig } from "./get-redis-config.util.js";

/**
 * Resolves effective root queue options from explicit `QueueModule` options and `ConfigService`.
 * @param options - Explicit root queue options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Resolved root queue options with module-only flags stripped.
 */
export function resolveQueueOptions(
  options: QueueModuleOptions | undefined,
  configService: ConfigService,
): QueueOptions {
  const queueOptions = { ...options };
  delete queueOptions.healthCheck;
  const envPrefix = configService.get("QUEUE_PREFIX")?.trim();
  const prefix =
    options?.prefix ??
    (envPrefix !== undefined && envPrefix !== "" ? envPrefix : undefined);
  return {
    ...queueOptions,
    ...(prefix !== undefined ? { prefix } : {}),
    connection: options?.connection ?? getRedisConfig(configService),
  };
}
