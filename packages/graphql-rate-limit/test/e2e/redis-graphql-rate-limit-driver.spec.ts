import { ConfigService } from "@nest-boot/config";
import {
  RedisModule,
  type ResolvedRedisConnection,
  resolveRedisUrl,
} from "@nest-boot/redis";
import { Test } from "@nestjs/testing";
import { Redis } from "ioredis";

import { GraphQLRateLimitDriver } from "../../src/drivers/index.js";
import { RedisGraphQLRateLimitDriver } from "../../src/drivers/redis-graphql-rate-limit.driver.js";
import { GraphQLRateLimitModule } from "../../src/graphql-rate-limit.module.js";
import { GraphQLRateLimitPlugin } from "../../src/graphql-rate-limit.plugin.js";

const redisUrl = ConfigService.get("REDIS_URL", "memory://");

describe("RedisGraphQLRateLimitDriver integration", () => {
  const key = `graphql-rate-limit:test:${String(process.pid)}`;
  let connection: ResolvedRedisConnection;
  let redis: Redis;
  let driver: RedisGraphQLRateLimitDriver;

  beforeAll(async () => {
    connection = await resolveRedisUrl(redisUrl);
    redis = new Redis(connection);
    driver = new RedisGraphQLRateLimitDriver(redis);
  });

  beforeEach(async () => {
    await redis.del(key);
  });

  afterAll(async () => {
    await redis.del(key);
    await driver.close();
    if ("close" in connection && typeof connection.close === "function") {
      await connection.close();
    }
  });

  it("settles an existing fractional bucket at its last reported whole balance", async () => {
    await redis.hset(key, "currentlyAvailable", "1999.5");
    const result = await driver.adjust({
      key,
      maximumAvailable: 2000,
      restoreRate: 1,
      points: -1,
    });
    expect(result.currentlyAvailable).toBe(1998);
    expect(await redis.hget(key, "currentlyAvailable")).toBe("1998");
  });

  it.each([
    { name: "elapsed restoration", elapsed: 2, expired: false },
    { name: "multiple in-flight refunds", elapsed: 1, expired: false },
    { name: "bucket expiration", elapsed: 0, expired: true },
  ])("caps refunds after $name", async ({ elapsed, expired }) => {
    const input = { key, maximumAvailable: 100, restoreRate: 25 };
    await driver.adjust({ ...input, points: -30 });
    await driver.adjust({ ...input, points: -30 });
    if (expired) {
      // Simulate Redis expiring this test bucket before the response refund.
      await redis.del(key);
    } else {
      const [timestamp] = await redis.time();
      await redis.hset(key, "updatedTimestamp", timestamp - elapsed);
    }

    const refunds = await Promise.all([
      driver.adjust({ ...input, points: 30 }),
      driver.adjust({ ...input, points: 30 }),
    ]);
    for (const refund of refunds) {
      expect(refund.blocked).toBe(false);
      expect(refund.currentlyAvailable).toBeLessThanOrEqual(100);
    }
    expect(refunds[1].currentlyAvailable).toBe(100);
    await expect(driver.adjust({ ...input, points: -101 })).resolves.toEqual({
      blocked: true,
      currentlyAvailable: 100,
    });
  });

  it("consumes, blocks, and restores points atomically", async () => {
    const input = {
      key,
      maximumAvailable: 1_000_000,
      restoreRate: 1,
      points: -600_000,
    };

    const consumed = await driver.adjust(input);
    expect(consumed.blocked).toBe(false);
    expect(consumed.currentlyAvailable).toBeGreaterThanOrEqual(400_000);
    expect(consumed.currentlyAvailable).toBeLessThan(400_010);

    const blocked = await driver.adjust({ ...input, points: -500_000 });
    expect(blocked.blocked).toBe(true);
    expect(blocked.currentlyAvailable).toBeGreaterThanOrEqual(400_000);
    expect(blocked.currentlyAvailable).toBeLessThan(400_010);

    const restored = await driver.adjust({ ...input, points: 300_000 });
    expect(restored.blocked).toBe(false);
    expect(restored.currentlyAvailable).toBeGreaterThanOrEqual(700_000);
    expect(restored.currentlyAvailable).toBeLessThan(700_010);
  });

  it("shares RedisModule's connection and lets only RedisModule close it", async () => {
    vi.stubEnv("REDIS_URL", redisUrl);
    const moduleRef = await Test.createTestingModule({
      imports: [RedisModule, GraphQLRateLimitModule],
    })
      .overrideProvider(GraphQLRateLimitPlugin)
      .useValue({})
      .compile();
    const sharedRedis = moduleRef.get(Redis);
    const sharedDriver = moduleRef.get(GraphQLRateLimitDriver);
    const quit = vi.spyOn(sharedRedis, "quit");
    const sharedKey = `${key}:shared`;

    try {
      expect(sharedDriver).toBeInstanceOf(RedisGraphQLRateLimitDriver);
      await sharedRedis.del(sharedKey);
      const result = await sharedDriver.adjust({
        key: sharedKey,
        maximumAvailable: 100,
        restoreRate: 1,
        points: -60,
      });
      expect(result).toEqual({ blocked: false, currentlyAvailable: 40 });
      expect(await sharedRedis.hget(sharedKey, "currentlyAvailable")).toBe(
        "40",
      );
      await sharedDriver.close();
      expect(quit).not.toHaveBeenCalled();
      await expect(sharedRedis.ping()).resolves.toBe("PONG");
    } finally {
      await sharedRedis.del(sharedKey);
      await moduleRef.close();
      vi.unstubAllEnvs();
    }

    expect(quit).toHaveBeenCalledTimes(1);
  });
});
