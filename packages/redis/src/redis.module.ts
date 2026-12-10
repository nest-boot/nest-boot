import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./redis.module-definition.js";
import { RedisCoreModule } from "./redis-core.module.js";

/**
 * Module that provides Redis connection using ioredis.
 *
 * The module automatically loads and parses `REDIS_URL` when explicit options
 * are not provided (for example, `redis://user:pass@host:6379/0`).
 */
@Module({
  imports: [RedisCoreModule],
  exports: [RedisCoreModule],
})
export class RedisModule extends ConfigurableModuleClass {}
