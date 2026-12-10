import type { RedisOptions } from "ioredis";

/** Configuration options for `RedisModule.forRoot` and `RedisModule.forRootAsync`. */
export type RedisModuleOptions = RedisOptions & {
  /**
   * Whether to register the Redis health indicator,
   * defaulting to `true`.
   */
  healthCheck?: boolean;
};
