import { type DynamicModule, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
  OPTIONS_TYPE,
} from "./graphql-rate-limit.module-definition.js";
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
export class GraphQLRateLimitModule extends ConfigurableModuleClass {
  /**
   * Registers the GraphQLRateLimitModule with the given options.
   * @param options - Configuration options including thresholds and storage driver
   * @returns Dynamic module configuration
   */
  static override forRoot(options: typeof OPTIONS_TYPE): DynamicModule {
    return super.forRoot(options);
  }

  /**
   * Registers the GraphQLRateLimitModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
