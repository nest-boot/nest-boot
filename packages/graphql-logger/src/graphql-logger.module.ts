import { type DynamicModule, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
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
