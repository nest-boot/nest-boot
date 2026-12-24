import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import { OWNED_MEMORY_REDIS_CLOSE } from "../queue.constants.js";
import { resolveQueueOptions } from "./resolve-queue-options.util.js";

describe("resolveQueueOptions", () => {
  it("strips healthCheck while preserving prototype getters for prefix and connection", async () => {
    class GetterQueueConfig {
      readonly #prefix = "getter-prefix";
      healthCheck = false;

      get prefix(): string {
        return this.#prefix;
      }

      get connection() {
        return { host: "getter.redis.internal", port: 6380 };
      }
    }

    const resolved = await resolveQueueOptions(
      new GetterQueueConfig(),
      createConfigStub({ QUEUE_PREFIX: "env-fallback" }),
    );

    expect(resolved).toEqual({
      prefix: "getter-prefix",
      connection: { host: "getter.redis.internal", port: 6380 },
    });
    expect("healthCheck" in resolved).toBe(false);
  });

  it("resolves explicit url option over REDIS_URL and tracks owned memory cleanup", async () => {
    const resolved = (await resolveQueueOptions(
      { url: "memory:///2", healthCheck: false },
      createConfigStub({ REDIS_URL: "redis://ambient.redis:6379/0" }),
    )) as Record<PropertyKey, unknown>;

    try {
      expect("url" in resolved).toBe(false);
      expect("healthCheck" in resolved).toBe(false);
      expect(resolved.connection).toMatchObject({
        Connector: expect.any(Function),
        db: 2,
      });
      expect(resolved[OWNED_MEMORY_REDIS_CLOSE]).toEqual(expect.any(Function));
    } finally {
      await (resolved[OWNED_MEMORY_REDIS_CLOSE] as () => Promise<void>)?.();
    }
  });
});
