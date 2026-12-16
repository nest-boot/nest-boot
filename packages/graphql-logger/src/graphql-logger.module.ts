import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./graphql-logger.module-definition.js";
import { GraphQLLoggerCoreModule } from "./graphql-logger-core.module.js";

/**
 * GraphQL request logging module.
 *
 * Adds the resolved operation's query hash, name and type to the request logger.
 * The plugin omits document text and variables.
 */
@Module({
  imports: [GraphQLLoggerCoreModule],
  exports: [GraphQLLoggerCoreModule],
})
export class GraphQLLoggerModule extends ConfigurableModuleClass {}
