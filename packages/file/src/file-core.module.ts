import type { EntityCtor } from "@mikro-orm/core";
import { AuthModule } from "@nest-boot/auth";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import {
  DatabaseModule,
  type EntityPrimaryKeyOptions,
} from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import { JwtModule } from "@nest-boot/jwt";
import { QueueModule } from "@nest-boot/queue";
import { ScheduleModule } from "@nest-boot/schedule";
import { ValidatorModule } from "@nest-boot/validator";
import { Module } from "@nestjs/common";
import { DiscoveryModule, DiscoveryService } from "@nestjs/core";

import { fileStatusEnum } from "./enums/file-status.enum.js";
import {
  BASE_MODULE_OPTIONS_TOKEN,
  FILE_REFERENCE_OWNERS,
  MODULE_OPTIONS_TOKEN,
} from "./file.constants.js";
import { ImportFileJob } from "./jobs/import-file.job.js";
import { ImportFileProcessor } from "./processors/import-file.processor.js";
import { FileQueue } from "./queues/file.queue.js";
import { FileRepository } from "./repositories/file.repository.js";
import { FileReferenceRepository } from "./repositories/file-reference.repository.js";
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
import { createManagedFileMapping } from "./utils/create-managed-file-mapping.util.js";
import { resolveFileOptions } from "./utils/resolve-file-options.util.js";

/** Singleton core module hosting file storage, link signing, lifecycle, database mappings, and background workers. */
@Module({
  imports: [
    GraphQLModule.forFeature({ enums: [fileStatusEnum] }),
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
        options?: EntityPrimaryKeyOptions,
      ) => {
        const providers = discovery.getProviders();
        const user = providers.some(
          (provider) => provider.token === UserFileService,
        );
        const workspace = providers.some(
          (provider) => provider.token === WorkspaceFileService,
        );
        if (!user && !workspace) {
          return { entities: [] };
        }
        const owners = providers
          .filter((provider) => provider.token === FILE_REFERENCE_OWNERS)
          .flatMap(
            (provider) =>
              provider.instance as readonly EntityCtor<FileReferenceOwner>[],
          );
        return {
          ...createManagedFileMapping(owners, { user, workspace }),
          primaryKey: options?.primaryKey,
        };
      },
    }),
  ],
  providers: [
    FileRepository,
    FileReferenceRepository,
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
    ImportFileJob,
    ImportFileProcessor,
    FileLifecycleService,
    FileService,
  ],
  exports: [FileService, FileStorageService, FileLinkService],
})
export class FileCoreModule {}
