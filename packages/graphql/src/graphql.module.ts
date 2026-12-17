import { Module } from "@nestjs/common";

import { GraphQLFeatureModule } from "#engine/graphql/graphql-feature.module.js";

import { DynamicEnumModule } from "./dynamic-enum.module.js";
import { ConfigurableModuleClass } from "./graphql.module-definition.js";
import { GraphQLCoreModule } from "./graphql-core.module.js";

/**
 * GraphQL module powered by Apollo Server.
 *
 * Provides code-first schema generation, GraphiQL support, and global exception filtering.
 */
@Module({
  imports: [GraphQLCoreModule, DynamicEnumModule],
  exports: [GraphQLCoreModule, DynamicEnumModule],
})
export class GraphQLModule extends ConfigurableModuleClass {
  /** Declares additional schema types and enums in this feature. */
  static readonly forFeature = GraphQLFeatureModule.forFeature;
  /** Resolves this feature’s types and enums with Nest dependency injection. */
  static readonly forFeatureAsync = GraphQLFeatureModule.forFeatureAsync;
}
