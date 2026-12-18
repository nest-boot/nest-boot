import { type DynamicModule, Module } from "@nestjs/common";

import { GRAPHQL_FEATURE } from "./graphql.constants.js";
import { ConfigurableModuleClass } from "./graphql.module-definition.js";
import { GraphQLCoreModule } from "./graphql-core.module.js";
import type { GraphQLFeatureOptions } from "./interfaces/graphql-feature-options.interface.js";

/**
 * GraphQL module powered by Apollo Server.
 *
 * Provides code-first schema generation, GraphiQL support, and built-in GraphQL error mapping.
 */
@Module({
  imports: [GraphQLCoreModule],
  exports: [GraphQLCoreModule],
})
export class GraphQLModule extends ConfigurableModuleClass {
  /**
   * Register types and enums for schemas that include this feature.
   * @param options Types and enums contributed by the feature.
   * @returns Module exposing this feature’s declarations.
   */
  static forFeature(options: GraphQLFeatureOptions): DynamicModule {
    // Nest's deep-hash module IDs cannot distinguish structurally equal type references.
    @Module({})
    class GraphQLFeatureModule {}

    return {
      module: GraphQLFeatureModule,
      providers: [{ provide: GRAPHQL_FEATURE, useValue: options }],
    };
  }
}
