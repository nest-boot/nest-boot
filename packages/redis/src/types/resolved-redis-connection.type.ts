import type { RedisOptions } from "ioredis";

import type { MemoryRedisConnection } from "./memory-redis-connection.type.js";

/** Connection options resolved from a standard or `memory://` Redis URL. */
export type ResolvedRedisConnection = RedisOptions | MemoryRedisConnection;
