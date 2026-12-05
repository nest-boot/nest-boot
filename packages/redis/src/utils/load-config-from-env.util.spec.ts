import { loadConfigFromEnv } from "./load-config-from-env.util.js";

describe("loadConfigFromEnv", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("parses REDIS_URL when set", () => {
    vi.stubEnv(
      "REDIS_URL",
      "rediss://user%40example.com:p%40ss%2Fword@redis.local:6380/2",
    );

    expect(loadConfigFromEnv()).toEqual({
      db: 2,
      host: "redis.local",
      password: "p@ss/word",
      port: 6380,
      tls: {},
      username: "user@example.com",
    });
  });

  it("returns an empty config object when REDIS_URL is unset", () => {
    vi.stubEnv("REDIS_URL", "");

    expect(loadConfigFromEnv()).toEqual({});
  });
});
