import { ConfigService } from "@nest-boot/config";

import { getRedisConfig } from "./get-redis-config.util.js";

/**
 * Creates an isolated ConfigService backed only by the supplied values.
 * @param values - Configuration entries to expose.
 * @returns Isolated ConfigService instance.
 */
function createConfig(values: Record<string, unknown> = {}): ConfigService {
  const configService = new ConfigService(values);
  Reflect.set(configService, "skipProcessEnv", true);
  return configService;
}

describe("getRedisConfig", () => {
  it("should load Redis config from TLS URL", () => {
    const configService = createConfig({
      REDIS_URL: "rediss://user%40example.com:p%40ss%2Fword@redis.local:6380/2",
    });

    expect(getRedisConfig(configService)).toEqual({
      db: 2,
      host: "redis.local",
      password: "p@ss/word",
      port: 6380,
      tls: {},
      username: "user@example.com",
    });
  });

  it("should omit optional URL values when not present", () => {
    const configService = createConfig({
      REDIS_URL: "redis://redis.local",
    });

    expect(getRedisConfig(configService)).toEqual({
      db: undefined,
      host: "redis.local",
      password: "",
      port: undefined,
      username: "",
    });
  });

  it("should strip brackets from an IPv6 URL hostname", () => {
    const configService = createConfig({
      REDIS_URL: "redis://[2001:db8::1]:6379/0",
    });

    expect(getRedisConfig(configService)).toMatchObject({
      host: "2001:db8::1",
      port: 6379,
    });
  });

  it("should return empty config when REDIS_URL is absent", () => {
    const configService = createConfig({});

    expect(getRedisConfig(configService)).toEqual({});
  });
});
