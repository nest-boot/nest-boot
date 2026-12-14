import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import { resolveQueueOptions } from "./resolve-queue-options.util.js";

describe("resolveQueueOptions", () => {
  it("strips healthCheck while preserving prototype getters for prefix and connection", () => {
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

    const resolved = resolveQueueOptions(
      new GetterQueueConfig(),
      createConfigStub({ QUEUE_PREFIX: "env-fallback" }),
    );

    expect(resolved).toEqual({
      prefix: "getter-prefix",
      connection: { host: "getter.redis.internal", port: 6380 },
    });
    expect("healthCheck" in resolved).toBe(false);
  });
});
