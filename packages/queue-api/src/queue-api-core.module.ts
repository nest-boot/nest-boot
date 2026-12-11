import { AuthModule } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { QueueModule } from "@nest-boot/queue";
import { RequestContextModule } from "@nest-boot/request-context";
import { Module } from "@nestjs/common";

import { Job } from "./entities/job.entity.js";
import { JobProcessor } from "./processors/job.processor.js";
import { JobQueue } from "./queues/job.queue.js";
import { JobRepository } from "./repositories/job.repository.js";
import { JobService } from "./services/job.service.js";
import { JobHistoryService } from "./services/job-history.service.js";

/** Singleton core module hosting job queue, processor, and service. */
@Module({
  imports: [
    QueueModule,
    AuthModule,
    GraphQLConnectionModule,
    RequestContextModule,
    DatabaseModule.forFeature({ entities: [Job] }),
  ],
  providers: [
    JobRepository,
    JobQueue,
    JobProcessor,
    JobHistoryService,
    JobService,
  ],
  exports: [JobService],
})
export class QueueApiCoreModule {}
