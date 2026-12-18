/** Result returned by a rate limit driver adjustment. */
export interface GraphQLRateLimitDriverResult {
  /** Whether the requested points could not be consumed. */
  blocked: boolean;
  /** Points remaining after the adjustment. */
  currentlyAvailable: number;
}
