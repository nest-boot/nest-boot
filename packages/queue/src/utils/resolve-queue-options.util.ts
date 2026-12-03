import type { ConfigService } from "@nest-boot/config";

import type { QueueModuleOptions } from "../types/queue-module-options.type.js";
import { getRedisConfig } from "./get-redis-config.util.js";

/**
 * Resolves effective root queue options from explicit `QueueModule` options and `ConfigService`.
 * @param options - Explicit root queue options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Resolved root queue options.
 */
export function resolveQueueOptions(
  options: QueueModuleOptions | undefined,
  configService: ConfigService,
): QueueModuleOptions {
  const envPrefix = configService.get<string>("QUEUE_PREFIX")?.trim();
  const prefix =
    options?.prefix ??
    (envPrefix !== undefined && envPrefix !== "" ? envPrefix : undefined);
  return {
    ...options,
    ...(prefix !== undefined ? { prefix } : {}),
    connection: options?.connection ?? getRedisConfig(configService),
  };
}
