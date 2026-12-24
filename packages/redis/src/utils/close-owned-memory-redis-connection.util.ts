import { OWNED_MEMORY_REDIS_CLOSE } from "../redis.constants.js";

interface OwnedMemoryRedisTarget {
  [OWNED_MEMORY_REDIS_CLOSE]?: () => Promise<void>;
}

/**
 * Releases any module-owned in-memory Redis handle attached to `target`.
 * @param target - Resolved module options object.
 */
export async function closeOwnedMemoryRedisConnection(
  target: unknown,
): Promise<void> {
  if (typeof target !== "object" || target === null) {
    return;
  }
  const close = (target as OwnedMemoryRedisTarget)[OWNED_MEMORY_REDIS_CLOSE];
  if (typeof close === "function") {
    await close();
  }
}
