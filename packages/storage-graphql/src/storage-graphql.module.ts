import { createDynamicResolver } from "@nest-boot/graphql";
import { Module } from "@nestjs/common";

import type { StorageGraphQLModuleOptions } from "./interfaces/storage-graphql-module-options.interface.js";
import { TemporaryFileUploadResolver } from "./resolvers/temporary-file-upload.resolver.js";
import {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
} from "./storage-graphql.module-definition.js";
import { resolveStorageGraphQLOptions } from "./utils/resolve-storage-graphql-options.util.js";

const temporaryFileUploadResolver = createDynamicResolver(
  TemporaryFileUploadResolver,
  {
    inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
    useFactory: (options?: StorageGraphQLModuleOptions) =>
      resolveStorageGraphQLOptions(options),
  },
);

/**
 * GraphQL transport module for the globally registered `StorageService`.
 *
 * Import directly for zero-config registration, or customize via
 * `StorageGraphQLModule.forRoot(options)` / `StorageGraphQLModule.forRootAsync(options)`.
 */
@Module({
  providers: [
    {
      provide: TemporaryFileUploadResolver,
      useClass: temporaryFileUploadResolver.resolver,
    },
    temporaryFileUploadResolver.provider,
  ],
})
export class StorageGraphQLModule extends ConfigurableModuleClass {}
