import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Module, type OnApplicationShutdown } from "@nestjs/common";
import { Redis, type RedisOptions } from "ioredis";

import { RedisHealthIndicator } from "./redis.health-indicator.js";
import { MODULE_OPTIONS_TOKEN } from "./redis.module-definition.js";
import { loadConfigFromEnv } from "./utils/load-config-from-env.util.js";

/** Internal singleton core module owning the ioredis client and shutdown lifecycle. */
@Module({
  imports: [ConfigModule],
  providers: [
    RedisHealthIndicator,
    {
      provide: Redis,
      inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }, ConfigService],
      useFactory: (options?: RedisOptions) =>
        new Redis({
          ...loadConfigFromEnv(),
          ...options,
        }),
    },
  ],
  exports: [Redis, RedisHealthIndicator],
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
