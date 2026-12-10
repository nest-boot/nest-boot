import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./graphql-connection.module-definition.js";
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
export class GraphQLConnectionModule extends ConfigurableModuleClass {}
