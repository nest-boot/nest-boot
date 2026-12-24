import { AuthModule } from "@nest-boot/auth";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import { JwtModule } from "@nest-boot/jwt";
import { QueueModule } from "@nest-boot/queue";
import { ScheduleModule } from "@nest-boot/schedule";
import { ValidatorModule } from "@nest-boot/validator";
import {
  Inject,
  Module,
  type OnApplicationShutdown,
  type OnModuleInit,
} from "@nestjs/common";
import { DiscoveryModule, DiscoveryService } from "@nestjs/core";

import { FileStatus } from "./enums/file-status.enum.js";
import {
  BASE_MODULE_OPTIONS_TOKEN,
  FILE_ATTACHMENT_ENTITIES,
  MODULE_OPTIONS_TOKEN,
} from "./file.constants.js";
import type { FileModuleOptions } from "./interfaces/file-module-options.interface.js";
import { ImportFileJob } from "./jobs/import-file.job.js";
import { ImportFileProcessor } from "./processors/import-file.processor.js";
import { FileQueue } from "./queues/file.queue.js";
import { FileRepository } from "./repositories/file.repository.js";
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
import type { FileAttachmentEntity } from "./types/file-attachment-entity.type.js";
import { closeOwnedTestingS3Server } from "./utils/close-owned-testing-s3-server.util.js";
import { createFileMapping } from "./utils/create-file-mapping.util.js";
import { ensureOwnedTestingS3Server } from "./utils/ensure-owned-testing-s3-server.util.js";
import { resolveFileOptions } from "./utils/resolve-file-options.util.js";

/** Singleton core module hosting file storage, link signing, lifecycle, database mappings, and background workers. */
@Module({
  imports: [
    GraphQLModule.forFeature({ enums: [FileStatus] }),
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
        const references = providers
          .filter((provider) => provider.token === FILE_ATTACHMENT_ENTITIES)
          .flatMap(
            (provider) => provider.instance as readonly FileAttachmentEntity[],
          );
        return createFileMapping(references, { user, workspace });
      },
    }),
  ],
  providers: [
    FileRepository,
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
export class FileCoreModule implements OnModuleInit, OnApplicationShutdown {
  /**
   * Creates a FileCoreModule instance.
   * @param options - Resolved file module options.
   */
  constructor(
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: FileModuleOptions,
  ) {}

  /** Starts any module-owned loopback testing S3 server after compilation succeeds. */
  async onModuleInit(): Promise<void> {
    await ensureOwnedTestingS3Server(this.options);
  }

  /** Stops any module-owned testing S3 server on shutdown. */
  async onApplicationShutdown(): Promise<void> {
    await closeOwnedTestingS3Server(this.options);
  }
}
