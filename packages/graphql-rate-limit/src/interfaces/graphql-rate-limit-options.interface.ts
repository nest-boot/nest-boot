import type { GraphQLContext } from "@nest-boot/graphql";
import { type RedisOptions } from "ioredis";

import { GraphQLRateLimitDriver } from "../drivers/index.js";

/** Configuration options for GraphQL rate limiting. */
export interface GraphQLRateLimitOptions {
  /**
   * Explicit storage driver. When omitted, an explicit `connection` creates a
   * separate Redis client; otherwise RedisModule's shared client is used when
   * available, falling back to memory.
   */
  driver?: GraphQLRateLimitDriver;
  /** Options for a separate Redis connection, overriding RedisModule's client. */
  connection?: RedisOptions;
  /** Maximum allowed query cost per request. */
  maxCost: number;
  /** Fallback for unpriced scalar and enum fields. `__typename` always costs zero. */
  defaultCost: number;
  /** Key prefix for rate limit state. */
  keyPrefix: string;
  /** Rate at which cost budget restores (points per second). */
  restoreRate: number;
  /** Maximum cost budget available per client. */
  maximumAvailable: number;
  /** Function to extract a unique client identifier from the request context. */
  getId: (args: GraphQLContext) => string;
}
