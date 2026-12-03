import { type DynamicModule, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
} from "./graphql-connection.module-definition.js";
import { GraphQLConnectionCoreModule } from "./graphql-connection-core.module.js";

/**
 * NestJS module that provides GraphQL connection-based pagination functionality.
 *
 * Provides the {@link ConnectionManager} service for
 * executing paginated queries following the Relay connection specification.
 * @see {@link ConnectionManager} for executing paginated queries
 * @see {@link ConnectionBuilder} for building connection types
 */
@Module({
  imports: [GraphQLConnectionCoreModule],
  exports: [GraphQLConnectionCoreModule],
})
export class GraphQLConnectionModule extends ConfigurableModuleClass {
  /**
   * Registers the GraphQLConnectionModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
