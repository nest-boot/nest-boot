import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./storage-graphql.module-definition.js";
import { StorageGraphQLCoreModule } from "./storage-graphql-core.module.js";

/**
 * GraphQL transport module for `StorageService`.
 *
 * Import directly for zero-config registration, or customize via
 * `StorageGraphQLModule.forRoot(options)` / `StorageGraphQLModule.forRootAsync(options)`.
 */
@Module({
  imports: [StorageGraphQLCoreModule],
  exports: [StorageGraphQLCoreModule],
})
export class StorageGraphQLModule extends ConfigurableModuleClass {}
