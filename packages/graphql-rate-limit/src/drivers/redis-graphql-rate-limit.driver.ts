import type { Redis } from "ioredis";

import type { GraphQLRateLimitDriverInput } from "../interfaces/graphql-rate-limit-driver-input.interface.js";
import type { GraphQLRateLimitDriverResult } from "../interfaces/graphql-rate-limit-driver-result.interface.js";
import { validateRateLimit } from "../utils/validate-rate-limit.util.js";
import { GraphQLRateLimitDriver } from "./graphql-rate-limit.driver.js";

const REDIS_COMMAND = "GRAPHQL_RATE_LIMIT_ADJUST";

interface RedisRateLimitClient {
  [REDIS_COMMAND](
    key: string,
    maximumAvailable: number,
    restoreRate: number,
    points: number,
  ): Promise<[number | null, number | string]>;
}

/** Redis-backed distributed GraphQL rate limit driver. */
export class RedisGraphQLRateLimitDriver extends GraphQLRateLimitDriver {
  /**
   * Creates a Redis-backed driver and registers its atomic Lua command.
   * @param redis - Redis client used by this driver
   * @param ownsConnection - Whether closing this driver also closes the client
   */
  constructor(
    private readonly redis: Redis,
    private readonly ownsConnection = true,
  ) {
    super();
    this.redis.defineCommand(REDIS_COMMAND, {
      numberOfKeys: 1,
      lua: /* lua */ `
        local currentTimestamp = redis.call("TIME")[1]

        local bucketKey = KEYS[1]
        local maximumAvailable = tonumber(ARGV[1])
        local restoreRate = tonumber(ARGV[2])
        local points = tonumber(ARGV[3])

        local keyExpireSeconds = math.ceil(maximumAvailable / restoreRate)

        -- Older buckets can contain fractions. Keep the whole balance previously reported by Redis.
        local stored = redis.call("HGET", bucketKey, "currentlyAvailable")
        local currentlyAvailable = math.floor(stored or maximumAvailable)
        local updatedTimestamp = redis.call("HGET", bucketKey, "updatedTimestamp") or currentTimestamp
        local intervalSeconds = currentTimestamp - updatedTimestamp
        if intervalSeconds > 0 then
          currentlyAvailable = math.min(maximumAvailable, currentlyAvailable + restoreRate * intervalSeconds)
        end

        local nextAvailable = currentlyAvailable + points
        local blocked = nextAvailable < 0
        if not blocked then
          currentlyAvailable = math.min(maximumAvailable, nextAvailable)
        end

        redis.call("HSET", bucketKey, "updatedTimestamp", currentTimestamp, "currentlyAvailable", currentlyAvailable)
        redis.call("EXPIRE", bucketKey, keyExpireSeconds)
        return { blocked, currentlyAvailable }
      `,
    });
  }

  /**
   * Applies an atomic Redis bucket adjustment.
   * @param input - Bucket key, limits, and signed change in available points
   * @returns The bucket state after the adjustment
   */
  async adjust(
    input: GraphQLRateLimitDriverInput,
  ): Promise<GraphQLRateLimitDriverResult> {
    validateRateLimit(input);
    const [blocked, currentlyAvailable] = await (
      this.redis as unknown as RedisRateLimitClient
    )[REDIS_COMMAND](
      input.key,
      input.maximumAvailable,
      input.restoreRate,
      input.points,
    );

    return {
      blocked: Boolean(blocked),
      currentlyAvailable: Number(currentlyAvailable),
    };
  }

  /** Gracefully closes the Redis connection owned by this driver. */
  override async close(): Promise<void> {
    if (this.ownsConnection) {
      await this.redis.quit();
    }
  }
}
