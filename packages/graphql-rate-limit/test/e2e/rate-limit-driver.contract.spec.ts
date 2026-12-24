import { ConfigService } from "@nest-boot/config";
import {
  type ResolvedRedisConnection,
  resolveRedisUrl,
} from "@nest-boot/redis";
import * as fc from "fast-check";
import { Redis } from "ioredis";

import {
  type GraphQLRateLimitDriver,
  MemoryGraphQLRateLimitDriver,
  RedisGraphQLRateLimitDriver,
} from "../../src/drivers/index.js";

const redisUrl = ConfigService.get("REDIS_URL", "memory://");

describe.each(["memory", "redis"])("%s rate limit driver", (backend) => {
  let connection: ResolvedRedisConnection | undefined;
  let redis: Redis | undefined;
  let driver: GraphQLRateLimitDriver;

  beforeEach(async () => {
    connection =
      backend === "redis" ? await resolveRedisUrl(redisUrl) : undefined;
    redis = connection ? new Redis(connection) : undefined;
    driver = redis
      ? new RedisGraphQLRateLimitDriver(redis)
      : new MemoryGraphQLRateLimitDriver();
  });

  afterEach(async () => {
    await driver.close();
    if (
      connection &&
      "close" in connection &&
      typeof connection.close === "function"
    ) {
      await connection.close();
    }
  });

  it("rejects fractional adjustments without changing the bucket", async () => {
    const key = `graphql-rate-limit:contract:${crypto.randomUUID()}`;
    const input = { key, maximumAvailable: 2000, restoreRate: 100 };
    try {
      for (const points of [-0.5, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
        await expect(driver.adjust({ ...input, points })).rejects.toThrow(
          RangeError,
        );
      }
      if (redis) {
        expect(await redis.exists(key)).toBe(0);
      }
      await expect(driver.adjust({ ...input, points: -1 })).resolves.toEqual({
        blocked: false,
        currentlyAvailable: 1999,
      });
    } finally {
      await redis?.del(key);
    }
  });

  it("admits only the reservations that fit and restores the balance on refund", async () => {
    const keys: string[] = [];
    try {
      await fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 8 }),
          fc.integer({ min: 1, max: 5 }),
          async (capacity, excess) => {
            // The bucket cannot refill a whole reservation during this test.
            const points = 1000;
            const maximumAvailable = points * capacity;
            const key = `graphql-rate-limit:contract:${crypto.randomUUID()}`;
            keys.push(key);
            const input = { key, maximumAvailable, restoreRate: 1 };
            const results = await Promise.all(
              Array.from({ length: capacity + excess }, () =>
                driver.adjust({ ...input, points: -points }),
              ),
            );
            expect(results.filter((result) => !result.blocked)).toHaveLength(
              capacity,
            );
            const refunded = await driver.adjust({
              ...input,
              points: maximumAvailable,
            });
            expect(refunded).toEqual({
              blocked: false,
              currentlyAvailable: maximumAvailable,
            });
          },
        ),
        { numRuns: 25 },
      );
    } finally {
      if (keys.length) {
        await redis?.del(...keys);
      }
    }
  });
});
