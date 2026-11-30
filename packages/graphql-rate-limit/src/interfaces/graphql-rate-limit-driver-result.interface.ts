/** Result returned by a rate limit driver update. */
export interface GraphQLRateLimitDriverResult {
  /** Whether the requested points could not be consumed. */
  blocked: boolean;
  /** Points remaining after the update. */
  currentlyAvailable: number;
}
