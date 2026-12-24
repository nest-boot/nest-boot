import type { ResolvedRedisConnection } from "../types/resolved-redis-connection.type.js";
import { attachOwnedMemoryRedisClose } from "./attach-owned-memory-redis-close.util.js";
import { closeOwnedMemoryRedisConnection } from "./close-owned-memory-redis-connection.util.js";

describe("closeOwnedMemoryRedisConnection", () => {
  it("ignores primitives, null, unowned targets, and non-function close properties", async () => {
    await expect(
      closeOwnedMemoryRedisConnection(undefined),
    ).resolves.toBeUndefined();
    await expect(
      closeOwnedMemoryRedisConnection(null),
    ).resolves.toBeUndefined();
    await expect(
      closeOwnedMemoryRedisConnection("not-an-object"),
    ).resolves.toBeUndefined();

    const plainTarget = {};
    attachOwnedMemoryRedisClose(plainTarget, { host: "127.0.0.1" });
    attachOwnedMemoryRedisClose(plainTarget, {
      close: "invalid",
    } as unknown as ResolvedRedisConnection);

    await expect(
      closeOwnedMemoryRedisConnection(plainTarget),
    ).resolves.toBeUndefined();
  });

  it("invokes the non-enumerable close callback attached to an owned target", async () => {
    const close = vi.fn(() => Promise.resolve());
    const target = {};

    attachOwnedMemoryRedisClose(target, { close });

    expect(Object.keys(target)).toEqual([]);
    await closeOwnedMemoryRedisConnection(target);
    expect(close).toHaveBeenCalledTimes(1);
  });
});
