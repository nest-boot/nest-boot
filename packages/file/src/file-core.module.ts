import type { EntityCtor } from "@mikro-orm/core";
import { AuthModule, UserService, WorkspaceService } from "@nest-boot/auth";
import { createDynamicController } from "@nest-boot/common";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { DatabaseModule } from "@nest-boot/database";
import { createDynamicResolver } from "@nest-boot/graphql";
import { JwtModule } from "@nest-boot/jwt";
import { QueueModule } from "@nest-boot/queue";
import { ScheduleModule } from "@nest-boot/schedule";
import { ValidatorModule } from "@nest-boot/validator";
import { Module } from "@nestjs/common";
import { DiscoveryModule, DiscoveryService } from "@nestjs/core";

import { FileRedirectController } from "./controllers/file-redirect.controller.js";
import {
  FILE_REFERENCE_OWNERS,
  MODULE_OPTIONS_TOKEN,
} from "./file.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./file.module-definition.js";
import type { FileModuleOptions } from "./interfaces/file-module-options.interface.js";
import { FileProcessor } from "./processors/file.processor.js";
import { FileQueue } from "./queues/file.queue.js";
import { TemporaryFileUploadResolver } from "./resolvers/temporary-file-upload.resolver.js";
import { UserFileResolver } from "./resolvers/user-file.resolver.js";
import { UserFilesResolver } from "./resolvers/user-files.resolver.js";
import { WorkspaceFileResolver } from "./resolvers/workspace-file.resolver.js";
import { WorkspaceFilesResolver } from "./resolvers/workspace-files.resolver.js";
import { FileRetentionScheduler } from "./schedulers/file-retention.scheduler.js";
import { FileService } from "./services/file.service.js";
import { FileLifecycleService } from "./services/file-lifecycle.service.js";
import { FileLinkService } from "./services/file-link.service.js";
import { FilePromotionService } from "./services/file-promotion.service.js";
import { FileStorageService } from "./services/file-storage.service.js";
import { FileStorageClientService } from "./services/file-storage-client.service.js";
import { FileTemporaryUploadService } from "./services/file-temporary-upload.service.js";
import { UserFileService } from "./services/user-file.service.js";
import { WorkspaceFileService } from "./services/workspace-file.service.js";
import type { FileReferenceOwner } from "./types/file-reference-owner.type.js";
import { createFileMapping } from "./utils/create-file-mapping.util.js";
import { resolveFileOptions } from "./utils/resolve-file-options.util.js";
import { resolveFileOwnerScope } from "./utils/resolve-file-owner-scope.util.js";

const temporaryUploadResolver = createDynamicResolver(
  TemporaryFileUploadResolver,
  {
    inject: [MODULE_OPTIONS_TOKEN],
    useFactory: (options: FileModuleOptions) => ({
      decorators: options.upload?.decorators ?? [],
    }),
  },
);

const redirectController = createDynamicController(FileRedirectController, {
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: (options: FileModuleOptions) =>
    options.redirect?.enabled === false
      ? { enabled: false }
      : {
          path: options.redirect?.path,
          decorators: options.redirect?.decorators,
        },
});

/** Shared file storage, resolvers, redirect controller and background workers. */
@Module({
  imports: [
    ConfigModule,
    AuthModule,
    JwtModule,
    QueueModule,
    ScheduleModule,
    ValidatorModule,
    DatabaseModule.forFeatureAsync({
      imports: [DiscoveryModule],
      inject: [
        DiscoveryService,
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
      ],
      useFactory: (
        discovery: DiscoveryService,
        options?: FileModuleOptions,
      ) => {
        const user = options?.user?.enabled !== false;
        const workspace = options?.workspace?.enabled !== false;
        if (!user && !workspace) {
          return { entities: [] };
        }
        const owners = discovery
          .getProviders()
          .filter((provider) => provider.token === FILE_REFERENCE_OWNERS)
          .flatMap(
            (provider) =>
              provider.instance as readonly EntityCtor<FileReferenceOwner>[],
          )
          .filter((owner) =>
            resolveFileOwnerScope(owner) === "user" ? user : workspace,
          );
        return createFileMapping(owners, { user, workspace });
      },
    }),
  ],
  controllers: [redirectController.controller],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: resolveFileOptions,
    },
    FileStorageClientService,
    FileTemporaryUploadService,
    FilePromotionService,
    FileStorageService,
    FileLinkService,
    FileRetentionScheduler,
    FileQueue,
    FileProcessor,
    FileLifecycleService,
    FileService,
    {
      provide: UserFileService,
      inject: [FileService, MODULE_OPTIONS_TOKEN],
      useFactory: (files: FileService, options: FileModuleOptions) =>
        options.user?.enabled === false ? null : new UserFileService(files),
    },
    {
      provide: WorkspaceFileService,
      inject: [FileService, MODULE_OPTIONS_TOKEN],
      useFactory: (files: FileService, options: FileModuleOptions) =>
        options.workspace?.enabled === false
          ? null
          : new WorkspaceFileService(files),
    },
    {
      provide: UserFileResolver,
      inject: [UserFileService, UserService],
      useFactory: (files: UserFileService | null, users: UserService | null) =>
        files && users ? new UserFileResolver(files, users) : null,
    },
    {
      provide: UserFilesResolver,
      inject: [UserFileService, UserService],
      useFactory: (files: UserFileService | null, users: UserService | null) =>
        files && users ? new UserFilesResolver(files) : null,
    },
    {
      provide: WorkspaceFileResolver,
      inject: [WorkspaceFileService, WorkspaceService],
      useFactory: (
        files: WorkspaceFileService | null,
        workspaces: WorkspaceService | null,
      ) => (files && workspaces ? new WorkspaceFileResolver(files) : null),
    },
    {
      provide: WorkspaceFilesResolver,
      inject: [WorkspaceFileService, WorkspaceService],
      useFactory: (
        files: WorkspaceFileService | null,
        workspaces: WorkspaceService | null,
      ) => (files && workspaces ? new WorkspaceFilesResolver(files) : null),
    },
    {
      provide: TemporaryFileUploadResolver,
      useClass: temporaryUploadResolver.resolver,
    },
    temporaryUploadResolver.provider,
    redirectController.provider,
  ],
  exports: [FileService, UserFileService, WorkspaceFileService],
})
export class FileCoreModule {}
