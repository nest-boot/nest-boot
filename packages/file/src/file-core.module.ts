import type { EntityCtor } from "@mikro-orm/core";
import { AuthModule, WorkspaceService } from "@nest-boot/auth";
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
import { MODULE_OPTIONS_TOKEN } from "./file.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./file.module-definition.js";
import type { FileModuleOptions } from "./interfaces/file-module-options.interface.js";
import type { FileReferenceOwner } from "./interfaces/file-reference-owner.interface.js";
import { FileProcessor } from "./processors/file.processor.js";
import { FileQueue } from "./queues/file.queue.js";
import { TemporaryFileUploadResolver } from "./resolvers/temporary-file-upload.resolver.js";
import { FileRetentionScheduler } from "./schedulers/file-retention.scheduler.js";
import { FileService } from "./services/file.service.js";
import { FileLifecycleService } from "./services/file-lifecycle.service.js";
import { FileLinkService } from "./services/file-link.service.js";
import { FileStorageService } from "./services/file-storage.service.js";
import { FILE_REFERENCE_OWNERS } from "./storage.constants.js";
import { createFileMapping } from "./utils/create-file-mapping.util.js";
import { resolveFileOptions } from "./utils/resolve-file-options.util.js";
import { FileResolver } from "./workspace/resolvers/file.resolver.js";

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
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: resolveFileOptions,
    },
    FileStorageService,
    FileLinkService,
    FileRetentionScheduler,
    FileQueue,
    FileProcessor,
    FileLifecycleService,
    FileService,
    {
      provide: FileResolver,
      inject: [FileService, WorkspaceService],
      useFactory: (files: FileService, workspaces: WorkspaceService | null) =>
        workspaces ? new FileResolver(files) : null,
    },
    {
      provide: TemporaryFileUploadResolver,
      useClass: temporaryUploadResolver.resolver,
    },
    temporaryUploadResolver.provider,
    redirectController.provider,
  ],
  exports: [FileService],
})
export class FileCoreModule {}
