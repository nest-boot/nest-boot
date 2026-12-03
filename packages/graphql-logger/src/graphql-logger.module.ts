import { type DynamicModule, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
  OPTIONS_TYPE,
} from "./graphql-logger.module-definition.js";
import { GraphQLLoggerCoreModule } from "./graphql-logger-core.module.js";

/**
 * GraphQL request logging module.
 *
 * Provides an Apollo Server plugin that logs GraphQL operations
 * including query details, variables, and execution timing.
 */
@Module({
  imports: [GraphQLLoggerCoreModule],
  exports: [GraphQLLoggerCoreModule],
})
export class GraphQLLoggerModule extends ConfigurableModuleClass {
  /**
   * Registers the GraphQLLoggerModule with the given options.
   * @param options - Configuration options for GraphQL logging
   * @returns Dynamic module configuration
   */
  static override forRoot(options: typeof OPTIONS_TYPE): DynamicModule {
    return super.forRoot(options);
  }

  /**
   * Registers the GraphQLLoggerModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
