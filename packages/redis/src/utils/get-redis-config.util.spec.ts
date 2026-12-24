import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import type { MemoryRedisConnection } from "../types/memory-redis-connection.type.js";
import { getRedisConfig } from "./get-redis-config.util.js";

describe("getRedisConfig", () => {
  it("should load Redis config from TLS URL", async () => {
    const configService = createConfigStub({
      REDIS_URL: "rediss://user%40example.com:p%40ss%2Fword@redis.local:6380/2",
    });

    await expect(getRedisConfig(configService)).resolves.toEqual({
      db: 2,
      host: "redis.local",
      password: "p@ss/word",
      port: 6380,
      tls: {},
      username: "user@example.com",
    });
  });

  it("should omit optional URL values when not present", async () => {
    const configService = createConfigStub({
      REDIS_URL: "redis://redis.local",
    });

    await expect(getRedisConfig(configService)).resolves.toEqual({
      db: undefined,
      host: "redis.local",
      password: "",
      port: undefined,
      username: "",
    });
  });

  it("should strip brackets from an IPv6 URL hostname", async () => {
    const configService = createConfigStub({
      REDIS_URL: "redis://[2001:db8::1]:6379/0",
    });

    await expect(getRedisConfig(configService)).resolves.toMatchObject({
      host: "2001:db8::1",
      port: 6379,
    });
  });

  it("should load in-memory socketless config from memory:// URL", async () => {
    const configService = createConfigStub({
      REDIS_URL: "memory:///3",
    });

    const resolved = (await getRedisConfig(
      configService,
    )) as MemoryRedisConnection;
    try {
      expect(resolved.Connector).toEqual(expect.any(Function));
      expect(resolved.db).toBe(3);
      expect(resolved.retryStrategy?.(1)).toBeNull();
    } finally {
      await resolved.close();
    }
  });

  it("should return empty config when REDIS_URL is absent", async () => {
    const configService = createConfigStub({});

    await expect(getRedisConfig(configService)).resolves.toEqual({});
  });
});
