import { AuthModule } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { QueueModule } from "@nest-boot/queue";
import { RequestContextModule } from "@nest-boot/request-context";
import { Module } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import { JobStatus } from "./enums/job-status.enum.js";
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
    GraphQLModule.forFeature({ enums: [JobStatus] }),
    DiscoveryModule,
    QueueModule,
    AuthModule,
    GraphQLConnectionModule,
    RequestContextModule,
    DatabaseModule,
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
