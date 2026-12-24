import { Redis } from "ioredis";

import { createMemoryRedisConnection } from "./create-memory-redis-connection.util.js";
import { resolveRedisUrl } from "./resolve-redis-url.util.js";

describe("createMemoryRedisConnection", () => {
  it("isolates unnamed connections without a shared scope and executes Lua with cmsgpack/cjson", async () => {
    const connA = await createMemoryRedisConnection();
    const connB = await createMemoryRedisConnection();
    const clientA = new Redis(connA);
    const clientB = new Redis(connB);

    try {
      expect(Object.keys(connA)).not.toContain("close");
      await clientA.set("isolated", "alpha");
      expect(await clientA.get("isolated")).toBe("alpha");
      expect(await clientB.get("isolated")).toBeNull();

      const luaResult = await clientA.eval(
        `
          local packed = cmsgpack.pack({ ok = true, n = tonumber(ARGV[1]) })
          local unpacked = cmsgpack.unpack(packed)
          return cjson.encode(unpacked)
        `,
        0,
        "42",
      );
      expect(JSON.parse(String(luaResult))).toEqual({ ok: true, n: 42 });
    } finally {
      await Promise.all([clientA.quit(), clientB.quit()]);
      await Promise.all([connA.close(), connB.close()]);
    }
  });

  it("shares unnamed memory:// connections concurrently within the same container scope and isolates distinct scopes", async () => {
    const scopeOne = {};
    const scopeTwo = {};

    const [connOneA, connOneB, connTwo] = await Promise.all([
      resolveRedisUrl("memory://", { scope: scopeOne }),
      resolveRedisUrl("memory://", { scope: scopeOne }),
      resolveRedisUrl("memory://", { scope: scopeTwo }),
    ]);

    const clientOneA = new Redis(connOneA);
    const clientOneB = new Redis(connOneB);
    const clientTwo = new Redis(connTwo);

    try {
      await clientOneA.set("container-key", "shared-in-scope-1");
      expect(await clientOneB.get("container-key")).toBe("shared-in-scope-1");
      expect(await clientTwo.get("container-key")).toBeNull();
    } finally {
      await Promise.all([
        clientOneA.quit(),
        clientOneB.quit(),
        clientTwo.quit(),
      ]);
      if ("close" in connOneA) {
        await connOneA.close();
      }
      if ("close" in connOneB) {
        await connOneB.close();
      }
      if ("close" in connTwo) {
        await connTwo.close();
      }
    }
  });

  it("reference-counts named memory://<name> instances and resets state once all handles close", async () => {
    const first = await resolveRedisUrl("memory://named-suite");
    const second = await resolveRedisUrl("memory://named-suite");
    const client1 = new Redis(first);
    const client2 = new Redis(second);

    await client1.set("shared", "persisted-while-referenced");
    await client1.quit();
    if ("close" in first) {
      await first.close();
      // Idempotent second close must not decrement the remaining reference.
      await first.close();
    }

    expect(await client2.get("shared")).toBe("persisted-while-referenced");
    await client2.quit();
    if ("close" in second) {
      await second.close();
    }

    const fresh = await resolveRedisUrl("memory://named-suite");
    const client3 = new Redis(fresh);
    try {
      expect(await client3.get("shared")).toBeNull();
    } finally {
      await client3.quit();
      if ("close" in fresh) {
        await fresh.close();
      }
    }
  });

  it("validates databaseCount and db bounds cleanly", async () => {
    await expect(
      createMemoryRedisConnection({ databaseCount: 0 }),
    ).rejects.toThrow(RangeError);
    await expect(
      createMemoryRedisConnection({ databaseCount: 4, db: 4 }),
    ).rejects.toThrow(RangeError);
  });
});
