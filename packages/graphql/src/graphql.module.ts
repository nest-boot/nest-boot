import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./graphql.module-definition.js";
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
export class GraphQLModule extends ConfigurableModuleClass {}
