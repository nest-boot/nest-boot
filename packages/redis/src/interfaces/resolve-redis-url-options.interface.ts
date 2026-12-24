/** Options for resolving a Redis connection URL. */
export interface ResolveRedisUrlOptions {
  /**
   * Optional container scope used to share unnamed `memory://` instances
   * across modules in the same NestJS application container.
   */
  scope?: object;
}
