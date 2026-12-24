import { OWNED_MEMORY_REDIS_CLOSE } from "../redis.constants.js";
import type { ResolvedRedisConnection } from "../types/resolved-redis-connection.type.js";

/**
 * Attaches an owned memory connection cleanup callback to a resolved options object.
 * @param target - Options object that will own the memory connection lifecycle.
 * @param connection - Connection returned by `resolveRedisUrl`.
 */
export function attachOwnedMemoryRedisClose(
  target: object,
  connection: ResolvedRedisConnection,
): void {
  if ("close" in connection && typeof connection.close === "function") {
    Object.defineProperty(target, OWNED_MEMORY_REDIS_CLOSE, {
      value: connection.close,
      enumerable: false,
      configurable: true,
    });
  }
}
