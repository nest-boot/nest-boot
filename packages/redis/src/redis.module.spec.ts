import { ConfigService } from "@nest-boot/config";
import { HealthCheckRegistry } from "@nest-boot/health-check";
import { Test } from "@nestjs/testing";
import { Redis } from "ioredis";

import { createConfigStub } from "../../config/test/fixtures/create-config-stub.mjs";

const { mockRedis, mockRedisInstance } = vi.hoisted(() => {
  const mockRedisInstance = {
    ping: vi.fn(() => Promise.resolve("PONG")),
    quit: vi.fn(() => Promise.resolve("OK")),
    status: "ready",
  };
  const mockRedis = vi.fn(function Redis() {
    return mockRedisInstance;
  });

  return { mockRedis, mockRedisInstance };
});

vi.mock("ioredis", () => ({
  __esModule: true,
  default: mockRedis,
  Redis: mockRedis,
}));

import * as publicApi from "./index.js";
import { RedisHealthIndicator } from "./redis.health-indicator.js";
import { RedisModule } from "./redis.module.js";

describe("RedisModule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does not publicly export loadConfigFromEnv", () => {
    expect(publicApi).not.toHaveProperty("loadConfigFromEnv");
  });

  it("provides a Redis client, merges REDIS_URL with options, registers health indicator by default, and quits on shutdown", async () => {
    vi.stubEnv("REDIS_URL", "redis://redis.local:6380/2");

    const moduleRef = await Test.createTestingModule({
      imports: [RedisModule],
    }).compile();
    let closed = false;
    try {
      await moduleRef.init();

      expect(moduleRef.get(Redis)).toBe(mockRedisInstance);
      expect(mockRedis).toHaveBeenCalledWith(
        expect.objectContaining({
          db: 2,
          host: "redis.local",
          port: 6380,
        }),
      );
      expect(moduleRef.get(RedisHealthIndicator)).toBeInstanceOf(
        RedisHealthIndicator,
      );
      expect(moduleRef.get(HealthCheckRegistry).healthIndicators).toHaveLength(
        1,
      );

      await moduleRef.close();
      closed = true;
      expect(mockRedisInstance.quit).toHaveBeenCalledTimes(1);
    } finally {
      if (!closed) {
        await moduleRef.close();
      }
    }
  });

  it("merges synchronous forRoot options, strips healthCheck, and disables health indicator when healthCheck is false", async () => {
    vi.stubEnv("REDIS_URL", "redis://redis.local:6379/0");

    const moduleRef = await Test.createTestingModule({
      imports: [
        RedisModule.forRoot({
          db: 1,
          healthCheck: false,
        }),
      ],
    }).compile();
    try {
      await moduleRef.init();

      expect(moduleRef.get(Redis)).toBe(mockRedisInstance);
      expect(mockRedis).toHaveBeenCalledWith({
        db: 1,
        host: "redis.local",
        password: "",
        port: 6379,
        username: "",
      });
      expect(moduleRef.get(RedisHealthIndicator)).toBeNull();
      expect(moduleRef.get(HealthCheckRegistry).healthIndicators).toHaveLength(
        0,
      );
    } finally {
      await moduleRef.close();
    }
  });

  it("resolves REDIS_URL through ConfigService instead of process.env directly", async () => {
    vi.stubEnv("REDIS_URL", "redis://ambient.redis:6379/0");

    const moduleRef = await Test.createTestingModule({
      imports: [RedisModule],
    })
      .overrideProvider(ConfigService)
      .useValue(createConfigStub({ REDIS_URL: "redis://config.redis:6382/3" }))
      .compile();

    try {
      expect(moduleRef.get(Redis)).toBe(mockRedisInstance);
      expect(mockRedis).toHaveBeenCalledWith(
        expect.objectContaining({
          db: 3,
          host: "config.redis",
          port: 6382,
        }),
      );
    } finally {
      await moduleRef.close();
    }
  });

  it("supports asynchronous forRootAsync registration", async () => {
    vi.stubEnv("REDIS_URL", "");

    const moduleRef = await Test.createTestingModule({
      imports: [
        RedisModule.forRootAsync({
          useFactory: async () => {
            await Promise.resolve();
            return { host: "async.redis", port: 6381 };
          },
        }),
      ],
    }).compile();

    try {
      expect(moduleRef.get(Redis)).toBe(mockRedisInstance);
      expect(mockRedis).toHaveBeenCalledWith({
        host: "async.redis",
        port: 6381,
      });
    } finally {
      await moduleRef.close();
    }
  });
});
