import type { RedisOptions } from "ioredis";

/**
 * Socketless in-memory `RedisOptions` handle backed by `js-redis-server`.
 * Calling `close()` releases this handle and disposes the underlying server
 * when its last handle closes.
 */
export type MemoryRedisConnection = RedisOptions & {
  /** Releases this handle and disposes the underlying server once no handles remain. */
  close: () => Promise<void>;
};
