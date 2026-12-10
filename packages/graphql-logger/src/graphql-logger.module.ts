import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./graphql-logger.module-definition.js";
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
export class GraphQLLoggerModule extends ConfigurableModuleClass {}
