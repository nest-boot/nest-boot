import { type DynamicModule, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
  OPTIONS_TYPE,
} from "./graphql.module-definition.js";
import { GraphQLCoreModule } from "./graphql-core.module.js";

/**
 * GraphQL module powered by Apollo Server.
 *
 * Wraps `@nestjs/graphql` with Apollo driver, providing schema-first
 * auto-generation, GraphiQL support, and global exception filtering.
 */
@Module({
  imports: [GraphQLCoreModule],
  exports: [GraphQLCoreModule],
})
export class GraphQLModule extends ConfigurableModuleClass {
  /**
   * Registers the GraphQLModule with the given options.
   * @param options - Apollo Server configuration options
   * @returns Dynamic module configuration
   */
  static override forRoot(options: typeof OPTIONS_TYPE): DynamicModule {
    return super.forRoot(options);
  }

  /**
   * Registers the GraphQLModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
