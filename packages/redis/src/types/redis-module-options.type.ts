import type { RedisOptions } from "ioredis";

/** Configuration options for `RedisModule.forRoot` and `RedisModule.forRootAsync`. */
export type RedisModuleOptions = RedisOptions & {
  /**
   * Optional Redis connection URL (`redis://`, `rediss://`, or `memory://`),
   * overriding `REDIS_URL` from `ConfigService`.
   */
  url?: string;
  /**
   * Whether to register the Redis health indicator,
   * defaulting to `true`.
   */
  healthCheck?: boolean;
};
