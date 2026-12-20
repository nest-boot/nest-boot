/// <reference lib="es2025.promise" />

import { TTLCache } from "@isaacs/ttlcache";

import { GraphQLRateLimitDriverInput } from "../interfaces/graphql-rate-limit-driver-input.interface.js";
import { GraphQLRateLimitDriverResult } from "../interfaces/graphql-rate-limit-driver-result.interface.js";
import { validateRateLimit } from "../utils/validate-rate-limit.util.js";
import { GraphQLRateLimitDriver } from "./graphql-rate-limit.driver.js";

interface MemoryBucket {
  currentlyAvailable: number;
  updatedAt: number;
}

/**
 * Process-local in-memory GraphQL rate limit driver.
 *
 * Buckets are isolated to one process and are not shared across replicas. Use
 * the Redis driver or a custom distributed driver when limits must be global.
 */
export class MemoryGraphQLRateLimitDriver extends GraphQLRateLimitDriver {
  private readonly buckets = new TTLCache<string, MemoryBucket>({
    checkAgeOnGet: true,
  });

  /**
   * Applies an atomic in-process bucket adjustment.
   * @param input - Bucket key, limits, and signed change in available points
   * @returns The bucket state after the adjustment
   */
  adjust(
    input: GraphQLRateLimitDriverInput,
  ): Promise<GraphQLRateLimitDriverResult> {
    return Promise.try(() => this.adjustBucket(input));
  }

  private adjustBucket(
    input: GraphQLRateLimitDriverInput,
  ): GraphQLRateLimitDriverResult {
    validateRateLimit(input);
    const now = Math.floor(Date.now() / 1000);
    const expirationSeconds = Math.ceil(
      input.maximumAvailable / input.restoreRate,
    );
    const storedBucket = this.buckets.get(input.key);
    const bucket = storedBucket ?? {
      currentlyAvailable: input.maximumAvailable,
      updatedAt: now,
    };

    const intervalSeconds = now - bucket.updatedAt;
    if (intervalSeconds > 0) {
      bucket.currentlyAvailable = Math.min(
        input.maximumAvailable,
        bucket.currentlyAvailable + input.restoreRate * intervalSeconds,
      );
    }

    bucket.updatedAt = now;

    const nextAvailable = bucket.currentlyAvailable + input.points;
    const blocked = nextAvailable < 0;
    if (!blocked) {
      bucket.currentlyAvailable = Math.min(
        input.maximumAvailable,
        nextAvailable,
      );
    }

    this.buckets.set(input.key, bucket, {
      ttl: expirationSeconds * 1000,
    });

    return {
      blocked,
      currentlyAvailable: bucket.currentlyAvailable,
    };
  }

  /** Clears all process-local buckets. */
  override close(): void {
    this.buckets.clear();
    this.buckets.cancelTimer();
  }
}
