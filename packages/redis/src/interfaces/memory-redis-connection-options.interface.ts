/** Options for creating an in-memory socketless Redis connection. */
export interface MemoryRedisConnectionOptions {
  /**
   * Shared instance name within the current Node.js process.
   * When omitted, `scope` shares an unnamed instance within a single container
   * and omitting both creates an isolated instance.
   */
  name?: string;
  /** Logical database index (`0` to `databaseCount - 1`). */
  db?: number;
  /** Total logical databases when creating a new instance (defaults to `16`). */
  databaseCount?: number;
  /**
   * Container token (such as Nest's `ModulesContainer`) used to share an
   * unnamed instance across modules in the same application container.
   */
  scope?: object;
}
