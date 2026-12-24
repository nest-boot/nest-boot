import { ConfigModule, ConfigService } from "@nest-boot/config";
import {
  HealthCheckModule,
  HealthCheckRegistry,
} from "@nest-boot/health-check";
import { Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { ModulesContainer } from "@nestjs/core";
import { Redis } from "ioredis";

import { MODULE_OPTIONS_TOKEN } from "./redis.constants.js";
import { RedisHealthIndicator } from "./redis.health-indicator.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./redis.module-definition.js";
import type { RedisModuleOptions } from "./types/redis-module-options.type.js";
import { closeOwnedMemoryRedisConnection } from "./utils/close-owned-memory-redis-connection.util.js";
import { resolveRedisOptions } from "./utils/resolve-redis-options.util.js";

/** Internal singleton core module owning the ioredis client and shutdown lifecycle. */
@Module({
  imports: [ConfigModule, HealthCheckModule],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
        ModulesContainer,
      ],
      useFactory: resolveRedisOptions,
    },
    {
      provide: Redis,
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (options: RedisModuleOptions) => {
        const connection: RedisModuleOptions = { ...options };
        delete connection.healthCheck;
        delete connection.url;
        return new Redis(connection);
      },
    },
    {
      provide: RedisHealthIndicator,
      inject: [Redis, MODULE_OPTIONS_TOKEN, HealthCheckRegistry],
      useFactory: (
        redis: Redis,
        options: RedisModuleOptions,
        healthCheckRegistry: HealthCheckRegistry,
      ): RedisHealthIndicator | null =>
        options.healthCheck !== false
          ? new RedisHealthIndicator(redis, healthCheckRegistry)
          : null,
    },
  ],
  exports: [Redis],
})
export class RedisCoreModule implements OnApplicationShutdown {
  /**
   * Creates a new RedisCoreModule instance.
   * @param redis - The ioredis client instance.
   * @param options - Resolved Redis module options.
   */
  constructor(
    private readonly redis: Redis,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: RedisModuleOptions,
  ) {}

  /** Gracefully closes the Redis connection and any owned in-memory store on shutdown. */
  async onApplicationShutdown(): Promise<void> {
    try {
      await this.redis.quit();
    } finally {
      await closeOwnedMemoryRedisConnection(this.options);
    }
  }
}
