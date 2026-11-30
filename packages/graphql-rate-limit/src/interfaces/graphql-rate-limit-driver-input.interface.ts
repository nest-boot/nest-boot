/** Input for one atomic rate limit bucket update. */
export interface GraphQLRateLimitDriverInput {
  /** Fully qualified bucket key. */
  key: string;
  /** Maximum number of points that the bucket can hold. */
  maximumAvailable: number;
  /** Number of points restored per second. */
  restoreRate: number;
  /** Points to consume; negative values restore points. */
  points: number;
}
