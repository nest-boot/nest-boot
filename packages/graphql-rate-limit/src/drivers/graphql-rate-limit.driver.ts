import type { GraphQLRateLimitDriverInput } from "../interfaces/graphql-rate-limit-driver-input.interface.js";
import type { GraphQLRateLimitDriverResult } from "../interfaces/graphql-rate-limit-driver-result.interface.js";

/**
 * Storage backend contract for GraphQL rate limit buckets.
 *
 * Implementations must update a bucket atomically so concurrent requests cannot
 * consume the same points.
 */
export abstract class GraphQLRateLimitDriver {
  /**
   * Applies one atomic update to a rate limit bucket.
   * @param input - Bucket key, limits, and points to consume or restore
   * @returns The bucket state after the update
   */
  abstract update(
    input: GraphQLRateLimitDriverInput,
  ): Promise<GraphQLRateLimitDriverResult>;

  /**
   * Releases resources owned by the driver during application shutdown.
   * @returns Value returned by the optional app close hook.
   */
  close(): Promise<void> | void {
    return undefined;
  }
}
