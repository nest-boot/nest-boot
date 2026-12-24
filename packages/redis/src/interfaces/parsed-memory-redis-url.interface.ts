/** Parsed components of a `memory://` Redis connection URL. */
export interface ParsedMemoryRedisUrl {
  /** Optional shared instance name within the current Node.js process. */
  name?: string;
  /** Optional logical database index. */
  db?: number;
}
