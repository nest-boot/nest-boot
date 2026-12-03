/** Cached outcome of an indicator attempt shared across concurrent and TTL-bounded calls. */
export interface AttemptCacheEntry {
  /** In-flight or settled execution promise. */
  promise: Promise<{
    status: "up" | "down";
    data: Record<string, unknown>;
    responseTime: number;
  }>;

  /** Epoch timestamp in milliseconds when the cached entry expires. */
  expiresAt: number;

  /** Whether the underlying run has settled so subsequent hits mark `cachedResponse: true`. */
  settled: boolean;
}
