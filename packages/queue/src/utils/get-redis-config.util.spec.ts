import type { MemoryRedisConnection } from "@nest-boot/redis/connection-options";

import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import { getRedisConfig } from "./get-redis-config.util.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

it("loads Redis URL credentials, database and TLS from ConfigService", async () => {
  const configService = createConfigStub({
    REDIS_URL: "rediss://user:p%40ss@redis.example:6380/2",
  });
  await expect(getRedisConfig(configService)).resolves.toMatchObject({
    host: "redis.example",
    port: 6380,
    username: "user",
    password: "p@ss",
    db: 2,
    tls: {},
  });
});

it("loads in-memory Redis options when REDIS_URL uses memory://", async () => {
  const configService = createConfigStub({
    REDIS_URL: "memory:///1",
  });
  const connection = (await getRedisConfig(
    configService,
  )) as MemoryRedisConnection;
  try {
    expect(connection.Connector).toEqual(expect.any(Function));
    expect(connection.db).toBe(1);
  } finally {
    await connection.close();
  }
});

it("uses Redis defaults when REDIS_URL is unset", async () => {
  vi.stubEnv("REDIS_URL", undefined);
  const configService = createConfigStub({});
  await expect(getRedisConfig(configService)).resolves.toEqual({});
});
