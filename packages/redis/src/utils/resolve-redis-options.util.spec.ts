import { Redis } from "ioredis";

import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import { closeOwnedMemoryRedisConnection } from "./close-owned-memory-redis-connection.util.js";
import { createMemoryRedisConnection } from "./create-memory-redis-connection.util.js";
import { resolveRedisOptions } from "./resolve-redis-options.util.js";

describe("resolveRedisOptions", () => {
  it("resolves explicit url over REDIS_URL and attaches module-owned cleanup", async () => {
    const resolved = await resolveRedisOptions(
      {
        url: "memory://owned-options-test/2",
        healthCheck: false,
      },
      createConfigStub({ REDIS_URL: "redis://ambient.redis:6379/0" }),
    );

    const client = new Redis(resolved);
    try {
      expect(resolved.healthCheck).toBe(false);
      expect(resolved.db).toBe(2);
      expect(resolved.host).toBeUndefined();
      await client.set("key", "value");
      expect(await client.get("key")).toBe("value");
    } finally {
      await client.quit();
      await closeOwnedMemoryRedisConnection(resolved);
    }

    const fresh = await createMemoryRedisConnection({
      name: "owned-options-test",
      db: 2,
    });
    const freshClient = new Redis(fresh);
    try {
      expect(await freshClient.get("key")).toBeNull();
    } finally {
      await freshClient.quit();
      await fresh.close();
    }
  });

  it("preserves caller-owned Connector options without consulting REDIS_URL or taking close ownership", async () => {
    const callerOwned = await createMemoryRedisConnection({
      name: "caller-owned-test",
    });
    const resolved = await resolveRedisOptions(
      callerOwned,
      createConfigStub({ REDIS_URL: "redis://ambient.redis:6379/0" }),
    );

    expect(resolved.Connector).toBe(callerOwned.Connector);
    expect(resolved.host).toBeUndefined();
    expect(resolved.healthCheck).toBe(true);

    // Module shutdown cleanup must not close caller-owned memory handles.
    await closeOwnedMemoryRedisConnection(resolved);

    const client = new Redis(callerOwned);
    try {
      expect(await client.ping()).toBe("PONG");
    } finally {
      await client.quit();
      await callerOwned.close();
    }
  });
});
