import { AuthModule } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import {
  createDynamicResolver,
  type DynamicResolverOptions,
} from "@nest-boot/graphql";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { QueueModule } from "@nest-boot/queue";
import { RequestContextModule } from "@nest-boot/request-context";
import { Module } from "@nestjs/common";

import { Job } from "./entities/job.entity.js";
import type { QueueApiModuleOptions } from "./interfaces/queue-api-module-options.interface.js";
import { JobProcessor } from "./processors/job.processor.js";
import { MODULE_OPTIONS_TOKEN } from "./queue-api.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./queue-api.module-definition.js";
import { JobQueue } from "./queues/job.queue.js";
import { JobResolver } from "./resolvers/job.resolver.js";
import { JobService } from "./services/job.service.js";
import { resolveQueueApiOptions } from "./utils/resolve-queue-api-options.util.js";

const jobResolver = createDynamicResolver(JobResolver, {
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: (options: Required<DynamicResolverOptions>) => options,
});

/** Singleton core module hosting job queue, processor, service, and dynamic GraphQL resolver. */
@Module({
  imports: [
    QueueModule,
    AuthModule,
    GraphQLConnectionModule,
    RequestContextModule,
    DatabaseModule.forFeature({ entities: [Job] }),
  ],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (
        options?: QueueApiModuleOptions,
      ): Required<DynamicResolverOptions> => resolveQueueApiOptions(options),
    },
    JobQueue,
    JobProcessor,
    JobService,
    {
      provide: JobResolver,
      useClass: jobResolver.resolver,
    },
    jobResolver.provider,
  ],
  exports: [JobService, JobResolver],
})
export class QueueApiCoreModule {}
