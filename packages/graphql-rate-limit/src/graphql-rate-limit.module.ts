import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./graphql-rate-limit.module-definition.js";
import { GraphQLRateLimitCoreModule } from "./graphql-rate-limit-core.module.js";

/**
 * GraphQL rate limiting module using a pluggable leaky bucket driver.
 *
 * Provides query complexity analysis and rate limiting for GraphQL operations.
 * Reuses the Redis client provided by `@nest-boot/redis` by default and falls
 * back to process-local memory when no Redis client is available.
 */
@Module({
  imports: [GraphQLRateLimitCoreModule],
  exports: [GraphQLRateLimitCoreModule],
})
export class GraphQLRateLimitModule extends ConfigurableModuleClass {}
