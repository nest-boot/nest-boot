import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import { getRedisConfig } from "./get-redis-config.util.js";

describe("getRedisConfig", () => {
  it("should load Redis config from TLS URL", () => {
    const configService = createConfigStub({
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
    const configService = createConfigStub({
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
    const configService = createConfigStub({
      REDIS_URL: "redis://[2001:db8::1]:6379/0",
    });

    expect(getRedisConfig(configService)).toMatchObject({
      host: "2001:db8::1",
      port: 6379,
    });
  });

  it("should return empty config when REDIS_URL is absent", () => {
    const configService = createConfigStub({});

    expect(getRedisConfig(configService)).toEqual({});
  });
});
