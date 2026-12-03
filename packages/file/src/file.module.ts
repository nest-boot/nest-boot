import type { EntityCtor } from "@mikro-orm/core";
import { AuthContext } from "@nest-boot/auth";
import { createDynamicController } from "@nest-boot/common";
import { DatabaseModule } from "@nest-boot/database";
import { createDynamicResolver, TypeMetadataStorage } from "@nest-boot/graphql";
import { QueueModule } from "@nest-boot/queue";
import { type DynamicModule, Global, Module } from "@nestjs/common";
import { DiscoveryModule, DiscoveryService, ModuleRef } from "@nestjs/core";

import { FileRedirectController } from "./controllers/file-redirect.controller.js";
import {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
} from "./file.module-definition.js";
import { FileFeatureModule } from "./file-feature.module.js";
import type { FileModuleOptions } from "./interfaces/file-module-options.interface.js";
import type { FileReferenceOwner } from "./interfaces/file-reference-owner.interface.js";
import { FileProcessor } from "./processors/file.processor.js";
import { FileQueue } from "./queues/file.queue.js";
import { TemporaryFileUploadResolver } from "./resolvers/temporary-file-upload.resolver.js";
import { FileRetentionScheduler } from "./schedulers/file-retention.scheduler.js";
import { FileImportService } from "./services/file-import.service.js";
import { FileLinkService } from "./services/file-link.service.js";
import { FileStorageService } from "./services/file-storage.service.js";
import { ManagedFileService } from "./services/managed-file.service.js";
import { FILE_REFERENCE_OWNERS } from "./storage.constants.js";
import { createFileMapping } from "./utils/create-file-mapping.util.js";
import { OPTIONAL_JWT_SERVICE_TOKEN } from "./utils/resolve-optional-jwt-service-token.util.js";
import { resolveRedirectControllerOptions } from "./utils/resolve-redirect-controller-options.util.js";
import { resolveUploadResolverOptions } from "./utils/resolve-upload-resolver-options.util.js";
import { FileResolver } from "./workspace/resolvers/file.resolver.js";
import { FileService } from "./workspace/services/file.service.js";
import { createFileOwnerResolver } from "./workspace/utils/create-file-owner-resolver.util.js";

const temporaryUploadResolver = createDynamicResolver(
  TemporaryFileUploadResolver,
  {
    inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
    useFactory: (options?: FileModuleOptions) =>
      resolveUploadResolverOptions(options?.upload),
  },
);

const redirectController = createDynamicController(FileRedirectController, {
  inject: [
    { token: MODULE_OPTIONS_TOKEN, optional: true },
    { token: OPTIONAL_JWT_SERVICE_TOKEN, optional: true },
  ],
  useFactory: resolveRedirectControllerOptions,
});

/**
 * Global module that provides an S3-backed {@link FileStorageService}.
 *
 * Import the module directly to read the supported S3 environment variables,
 * or use {@link FileModule.forRoot} and {@link FileModule.forRootAsync}
 * for explicit configuration. The AWS SDK
 * clients remain private implementation details owned by {@link FileStorageService}.
 */
@Global()
@Module({
  imports: [
    QueueModule,
    DatabaseModule.forFeatureAsync({
      imports: [DiscoveryModule],
      inject: [DiscoveryService],
      useFactory: (discovery: DiscoveryService) => {
        const owners = discovery
          .getProviders()
          .filter((provider) => provider.token === FILE_REFERENCE_OWNERS)
          .flatMap(
            (provider) =>
              provider.instance as readonly EntityCtor<FileReferenceOwner>[],
          );
        return createFileMapping(owners);
      },
    }),
  ],
  controllers: [redirectController.controller],
  providers: [
    FileStorageService,
    FileLinkService,
    ManagedFileService,
    FileRetentionScheduler,
    FileQueue,
    FileProcessor,
    FileImportService,
    {
      provide: FileService,
      inject: [ModuleRef, { token: AuthContext, optional: true }],
      useFactory: (moduleRef: ModuleRef, authContext?: AuthContext) =>
        authContext ? moduleRef.create(FileService) : null,
    },
    {
      provide: FileResolver,
      inject: [FileService],
      useFactory: (files: FileService | null) =>
        files && new FileResolver(files),
    },
    {
      provide: TemporaryFileUploadResolver,
      useClass: temporaryUploadResolver.resolver,
    },
    temporaryUploadResolver.provider,
    redirectController.provider,
  ],
  exports: [
    FileLinkService,
    FileStorageService,
    ManagedFileService,
    FileService,
  ],
})
export class FileModule extends ConfigurableModuleClass {
  /**
   * Registers all file reference owners and adds a files field to GraphQL object types.
   * @param owners - BaseEntity subclasses with a non-null workspace relation.
   * @returns A local registration collected before database discovery.
   */
  static forFeature(
    owners: readonly EntityCtor<FileReferenceOwner>[],
  ): DynamicModule {
    const entities = [...new Set(owners)];
    const objectTypes = new Set(
      TypeMetadataStorage.getObjectTypesMetadata().map(({ target }) => target),
    );
    return {
      module: FileFeatureModule,
      providers: [
        { provide: FILE_REFERENCE_OWNERS, useValue: entities },
        ...entities
          .filter((owner) => objectTypes.has(owner))
          .map(createFileOwnerResolver),
      ],
    };
  }
}
