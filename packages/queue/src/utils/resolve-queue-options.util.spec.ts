import type { ConfigService } from "@nest-boot/config";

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

    const configService = {
      get: vi.fn(() => "env-fallback"),
    } as unknown as ConfigService;

    const resolved = resolveQueueOptions(
      new GetterQueueConfig(),
      configService,
    );

    expect(resolved).toEqual({
      prefix: "getter-prefix",
      connection: { host: "getter.redis.internal", port: 6380 },
    });
    expect("healthCheck" in resolved).toBe(false);
  });
});
