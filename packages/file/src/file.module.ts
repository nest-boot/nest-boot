import type { EntityCtor } from "@mikro-orm/core";
import { AuthContext } from "@nest-boot/auth";
import { createDynamicController } from "@nest-boot/common";
import { DatabaseModule } from "@nest-boot/database";
import { createDynamicResolver, TypeMetadataStorage } from "@nest-boot/graphql";
import { type DynamicModule, Global, Module } from "@nestjs/common";
import { DiscoveryModule, DiscoveryService, ModuleRef } from "@nestjs/core";

import { FileDownloadController } from "./controllers/file-download.controller.js";
import { FileUploadController } from "./controllers/file-upload.controller.js";
import {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
} from "./file.module-definition.js";
import { FileFeatureModule } from "./file-feature.module.js";
import type { FileEntities } from "./interfaces/file-entities.interface.js";
import type { FileModuleOptions } from "./interfaces/file-module-options.interface.js";
import { TemporaryFileUploadResolver } from "./resolvers/temporary-file-upload.resolver.js";
import { FileRetentionScheduler } from "./schedulers/file-retention.scheduler.js";
import { FileStorageService } from "./services/file-storage.service.js";
import { ManagedFileService } from "./services/managed-file.service.js";
import { FILE_ENTITIES, FILE_REFERENCE_OWNERS } from "./storage.constants.js";
import { createFileMapping } from "./utils/create-file-mapping.util.js";
import { resolveDownloadControllerOptions } from "./utils/resolve-download-controller-options.util.js";
import { resolveFileEntities } from "./utils/resolve-file-entities.util.js";
import { resolveFileGraphQLOptions } from "./utils/resolve-file-graphql-options.util.js";
import { OPTIONAL_JWT_SERVICE_TOKEN } from "./utils/resolve-optional-jwt-service-token.util.js";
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
    useFactory: (options?: FileModuleOptions) =>
      resolveFileGraphQLOptions(options?.graphql),
  },
);

const downloadController = createDynamicController(FileDownloadController, {
  inject: [
    { token: MODULE_OPTIONS_TOKEN, optional: true },
    { token: OPTIONAL_JWT_SERVICE_TOKEN, optional: true },
  ],
  useFactory: resolveDownloadControllerOptions,
});

const uploadController = createDynamicController(FileUploadController, {
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: resolveUploadControllerOptions,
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
    DatabaseModule.forFeatureAsync({
      imports: [DiscoveryModule],
      inject: [DiscoveryService, FILE_ENTITIES],
      useFactory: (discovery: DiscoveryService, entities: FileEntities) => {
        const owners = discovery
          .getProviders()
          .filter((provider) => provider.token === FILE_REFERENCE_OWNERS)
          .flatMap(
            (provider) =>
              provider.instance as readonly EntityCtor<WorkspaceFileOwner>[],
          );
        return createFileMapping(owners, entities);
      },
    }),
  ],
  controllers: [downloadController.controller, uploadController.controller],
  providers: [
    {
      provide: FILE_ENTITIES,
      inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: FileModuleOptions) =>
        resolveFileEntities(options?.entities),
    },
    FileStorageService,
    ManagedFileService,
    FileRetentionScheduler,
    {
      provide: FileService,
      inject: [
        FILE_ENTITIES,
        ModuleRef,
        { token: AuthContext, optional: true },
      ],
      useFactory: (
        entities: FileEntities,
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
  exports: [FileStorageService, ManagedFileService, FileService, FILE_ENTITIES],
})
export class FileModule extends ConfigurableModuleClass {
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
