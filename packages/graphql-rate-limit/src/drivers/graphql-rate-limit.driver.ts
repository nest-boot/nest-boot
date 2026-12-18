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
   * Atomically refills the bucket and adds the signed points to its balance.
   * Reject a debit that would make the balance negative. Cap refunds at capacity.
   * @param input - Bucket key, limits, and signed change in available points
   * @returns The bucket state after the adjustment
   */
  abstract adjust(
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
