import { AuthModule } from "@nest-boot/auth";
import {
  DatabaseModule,
  type EntityPrimaryKeyOptions,
} from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { QueueModule } from "@nest-boot/queue";
import { RequestContextModule } from "@nest-boot/request-context";
import { Module } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import { Job } from "./entities/job.entity.js";
import { jobStatusEnum } from "./enums/job-status.enum.js";
import { JOB_HISTORY_OPTIONS } from "./job-history.constants.js";
import { CleanupJob } from "./jobs/cleanup.job.js";
import { SyncJob } from "./jobs/sync.job.js";
import { CleanupProcessor } from "./processors/cleanup.processor.js";
import { SyncProcessor } from "./processors/sync.processor.js";
import { JobQueue } from "./queues/job.queue.js";
import { JobRepository } from "./repositories/job.repository.js";
import { JobService } from "./services/job.service.js";
import { JobHistoryService } from "./services/job-history.service.js";
import { JobVisibilityService } from "./services/job-visibility.service.js";

/** Singleton core module hosting job queue, processor, and service. */
@Module({
  imports: [
    GraphQLModule.forFeature({ enums: [jobStatusEnum] }),
    DiscoveryModule,
    QueueModule,
    AuthModule,
    GraphQLConnectionModule,
    RequestContextModule,
    DatabaseModule.forFeatureAsync({
      inject: [{ token: JOB_HISTORY_OPTIONS, optional: true }],
      useFactory: (options?: EntityPrimaryKeyOptions) => ({
        entities: [Job],
        primaryKey: options?.primaryKey,
      }),
    }),
  ],
  providers: [
    JobRepository,
    JobQueue,
    CleanupJob,
    SyncJob,
    SyncProcessor,
    CleanupProcessor,
    JobHistoryService,
    JobVisibilityService,
    JobService,
  ],
  exports: [JobService],
})
export class JobHistoryCoreModule {}
