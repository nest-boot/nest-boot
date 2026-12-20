/** Input for one atomic rate limit bucket adjustment. */
export interface GraphQLRateLimitDriverInput {
  /** Fully qualified bucket key. */
  key: string;
  /** Maximum number of points that the bucket can hold. */
  maximumAvailable: number;
  /** Number of points restored per second. */
  restoreRate: number;
  /** Signed safe integer change in available points. Negative values debit, positive values refund. */
  points: number;
}
