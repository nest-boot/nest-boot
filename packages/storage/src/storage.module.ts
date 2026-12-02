import type { EntityCtor } from "@mikro-orm/core";
import { AuthContext } from "@nest-boot/auth";
import { createDynamicController } from "@nest-boot/common";
import { DatabaseModule } from "@nest-boot/database";
import { createDynamicResolver, TypeMetadataStorage } from "@nest-boot/graphql";
import { type DynamicModule, Global, Module } from "@nestjs/common";
import { DiscoveryModule, DiscoveryService, ModuleRef } from "@nestjs/core";

import { StorageDownloadController } from "./controllers/storage-download.controller.js";
import { StorageUploadController } from "./controllers/storage-upload.controller.js";
import type { StorageEntities } from "./interfaces/storage-entities.interface.js";
import type { StorageModuleOptions } from "./interfaces/storage-module-options.interface.js";
import { TemporaryFileUploadResolver } from "./resolvers/temporary-file-upload.resolver.js";
import { FileRetentionScheduler } from "./schedulers/file-retention.scheduler.js";
import { StorageService } from "./services/storage.service.js";
import { StorageFileService } from "./services/storage-file.service.js";
import {
  FILE_REFERENCE_OWNERS,
  STORAGE_ENTITIES,
} from "./storage.constants.js";
import {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
} from "./storage.module-definition.js";
import { StorageFeatureModule } from "./storage-feature.module.js";
import { createStorageMapping } from "./utils/create-storage-mapping.util.js";
import { resolveDownloadControllerOptions } from "./utils/resolve-download-controller-options.util.js";
import { OPTIONAL_JWT_SERVICE_TOKEN } from "./utils/resolve-optional-jwt-service-token.util.js";
import { resolveStorageEntities } from "./utils/resolve-storage-entities.util.js";
import { resolveStorageGraphQLOptions } from "./utils/resolve-storage-graphql-options.util.js";
import { resolveUploadControllerOptions } from "./utils/resolve-upload-controller-options.util.js";
import { File } from "./workspace/entities/file.entity.js";
import type { WorkspaceFileOwner } from "./workspace/interfaces/workspace-file-owner.interface.js";
import { FileResolver } from "./workspace/resolvers/file.resolver.js";
import { FileService } from "./workspace/services/file.service.js";
import { createFileOwnerResolver } from "./workspace/utils/create-file-owner-resolver.util.js";

const temporaryUploadResolver = createDynamicResolver(
  TemporaryFileUploadResolver,
  {
    inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
    useFactory: (options?: StorageModuleOptions) =>
      resolveStorageGraphQLOptions(options?.graphql),
  },
);

const downloadController = createDynamicController(StorageDownloadController, {
  inject: [
    { token: MODULE_OPTIONS_TOKEN, optional: true },
    { token: OPTIONAL_JWT_SERVICE_TOKEN, optional: true },
  ],
  useFactory: resolveDownloadControllerOptions,
});

const uploadController = createDynamicController(StorageUploadController, {
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: resolveUploadControllerOptions,
});

/**
 * Global module that provides an S3-backed {@link StorageService}.
 *
 * Import the module directly to read the supported S3 environment variables,
 * or use {@link StorageModule.forRoot} and {@link StorageModule.forRootAsync}
 * for explicit configuration. The AWS SDK
 * clients remain private implementation details owned by {@link StorageService}.
 */
@Global()
@Module({
  imports: [
    DatabaseModule.forFeatureAsync({
      imports: [DiscoveryModule],
      inject: [DiscoveryService, STORAGE_ENTITIES],
      useFactory: (discovery: DiscoveryService, entities: StorageEntities) => {
        const owners = discovery
          .getProviders()
          .filter((provider) => provider.token === FILE_REFERENCE_OWNERS)
          .flatMap(
            (provider) =>
              provider.instance as readonly EntityCtor<WorkspaceFileOwner>[],
          );
        return createStorageMapping(owners, entities);
      },
    }),
  ],
  controllers: [downloadController.controller, uploadController.controller],
  providers: [
    {
      provide: STORAGE_ENTITIES,
      inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: StorageModuleOptions) =>
        resolveStorageEntities(options?.entities),
    },
    StorageService,
    StorageFileService,
    FileRetentionScheduler,
    {
      provide: FileService,
      inject: [
        STORAGE_ENTITIES,
        ModuleRef,
        { token: AuthContext, optional: true },
      ],
      useFactory: (
        entities: StorageEntities,
        moduleRef: ModuleRef,
        authContext?: AuthContext,
      ) =>
        authContext && entities.File === File
          ? moduleRef.create(FileService)
          : null,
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
    downloadController.provider,
    uploadController.provider,
  ],
  exports: [StorageService, StorageFileService, FileService, STORAGE_ENTITIES],
})
export class StorageModule extends ConfigurableModuleClass {
  /**
   * Registers all file reference owners and adds a files field to GraphQL object types.
   * @param owners - BaseEntity subclasses with a non-null workspace relation.
   * @returns A local registration collected before database discovery.
   */
  static forFeature(
    owners: readonly EntityCtor<WorkspaceFileOwner>[],
  ): DynamicModule {
    const entities = [...new Set(owners)];
    const objectTypes = new Set(
      TypeMetadataStorage.getObjectTypesMetadata().map(({ target }) => target),
    );
    return {
      module: StorageFeatureModule,
      providers: [
        { provide: FILE_REFERENCE_OWNERS, useValue: entities },
        ...entities
          .filter((owner) => objectTypes.has(owner))
          .map(createFileOwnerResolver),
      ],
    };
  }
}
