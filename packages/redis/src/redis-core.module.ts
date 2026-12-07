import { ConditionalModule } from "@nest-boot/common";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { HealthCheckModule } from "@nest-boot/health-check";
import { Module, type OnApplicationShutdown } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Redis } from "ioredis";

import { MODULE_OPTIONS_TOKEN } from "./redis.constants.js";
import { RedisHealthIndicator } from "./redis.health-indicator.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./redis.module-definition.js";
import type { RedisModuleOptions } from "./types/redis-module-options.type.js";
import { resolveRedisOptions } from "./utils/resolve-redis-options.util.js";

/** Internal singleton core module owning the ioredis client and shutdown lifecycle. */
@Module({
  imports: [
    ConfigModule,
    ConditionalModule.registerWhen(() => HealthCheckModule, {
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: RedisModuleOptions) =>
        options?.healthCheck !== false,
    }),
  ],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: resolveRedisOptions,
    },
    {
      provide: Redis,
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (options: RedisModuleOptions) => {
        const connection: RedisModuleOptions = { ...options };
        delete connection.healthCheck;
        return new Redis(connection);
      },
    },
    {
      provide: RedisHealthIndicator,
      inject: [Redis, MODULE_OPTIONS_TOKEN, ModuleRef],
      useFactory: (
        redis: Redis,
        options: RedisModuleOptions,
        moduleRef: ModuleRef,
      ): RedisHealthIndicator | null =>
        options.healthCheck !== false
          ? new RedisHealthIndicator(redis, moduleRef)
          : null,
    },
  ],
  exports: [Redis],
})
export class RedisCoreModule implements OnApplicationShutdown {
  /**
   * Creates a new RedisCoreModule instance.
   * @param redis - The ioredis client instance
   */
  constructor(private readonly redis: Redis) {}

  /** Gracefully closes the Redis connection when the application shuts down. */
  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit();
  }
}
