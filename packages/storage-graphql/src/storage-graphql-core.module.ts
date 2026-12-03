import { createDynamicResolver } from "@nest-boot/graphql";
import { StorageModule } from "@nest-boot/storage";
import { Module } from "@nestjs/common";

import type { StorageGraphQLModuleOptions } from "./interfaces/storage-graphql-module-options.interface.js";
import { TemporaryFileUploadResolver } from "./resolvers/temporary-file-upload.resolver.js";
import { MODULE_OPTIONS_TOKEN } from "./storage-graphql.module-definition.js";
import { resolveStorageGraphQLOptions } from "./utils/resolve-storage-graphql-options.util.js";

const temporaryFileUploadResolver = createDynamicResolver(
  TemporaryFileUploadResolver,
  {
    inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
    useFactory: (options?: StorageGraphQLModuleOptions) =>
      resolveStorageGraphQLOptions(options),
  },
);

/** Singleton core module hosting the dynamic temporary file upload resolver. */
@Module({
  imports: [StorageModule],
  providers: [
    {
      provide: TemporaryFileUploadResolver,
      useClass: temporaryFileUploadResolver.resolver,
    },
    temporaryFileUploadResolver.provider,
  ],
  exports: [TemporaryFileUploadResolver],
})
export class StorageGraphQLCoreModule {}
