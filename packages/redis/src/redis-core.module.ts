import { ConditionalModule } from "@nest-boot/common";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { HealthCheckModule } from "@nest-boot/health-check";
import { Module, type OnApplicationShutdown } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Redis } from "ioredis";

import { RedisHealthIndicator } from "./redis.health-indicator.js";
import { MODULE_OPTIONS_TOKEN } from "./redis.module-definition.js";
import type { RedisModuleOptions } from "./types/redis-module-options.type.js";
import { loadConfigFromEnv } from "./utils/load-config-from-env.util.js";

/** Internal singleton core module owning the ioredis client and shutdown lifecycle. */
@Module({
  imports: [
    ConfigModule,
    ConditionalModule.registerWhen(() => HealthCheckModule, {
      inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: RedisModuleOptions) =>
        options?.healthCheck !== false,
    }),
  ],
  providers: [
    {
      provide: Redis,
      inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }, ConfigService],
      useFactory: (options?: RedisModuleOptions) => {
        const redisOptions = { ...options };
        delete redisOptions.healthCheck;
        return new Redis({
          ...loadConfigFromEnv(),
          ...redisOptions,
        });
      },
    },
    {
      provide: RedisHealthIndicator,
      inject: [
        Redis,
        { token: MODULE_OPTIONS_TOKEN, optional: true },
        ModuleRef,
      ],
      useFactory: (
        redis: Redis,
        options: RedisModuleOptions | undefined,
        moduleRef: ModuleRef,
      ): RedisHealthIndicator | null =>
        options?.healthCheck === false
          ? null
          : new RedisHealthIndicator(redis, undefined, moduleRef),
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
