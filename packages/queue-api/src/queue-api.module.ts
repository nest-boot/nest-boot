import { DatabaseModule } from "@nest-boot/database";
import { createDynamicResolver } from "@nest-boot/graphql";
import { QueueModule } from "@nest-boot/queue";
import { Global, Module } from "@nestjs/common";

import { Job } from "./entities/job.entity.js";
import type { QueueApiModuleOptions } from "./interfaces/queue-api-module-options.interface.js";
import { JobProcessor } from "./processors/job.processor.js";
import {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
} from "./queue-api.module-definition.js";
import { JobQueue } from "./queues/job.queue.js";
import { JobResolver } from "./resolvers/job.resolver.js";
import { JobService } from "./services/job.service.js";
import { resolveQueueApiOptions } from "./utils/resolve-queue-api-options.util.js";

const jobResolver = createDynamicResolver(JobResolver, {
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: (options?: QueueApiModuleOptions) =>
    resolveQueueApiOptions(options),
});

/** Authenticated Job APIs using the application's global database and auth configuration. */
@Global()
@Module({
  imports: [
    QueueModule,
    DatabaseModule.forFeatureAsync({ useFactory: () => [Job] }),
  ],
  providers: [
    JobQueue,
    JobProcessor,
    JobService,
    {
      provide: JobResolver,
      useClass: jobResolver.resolver,
    },
    jobResolver.provider,
  ],
  exports: [JobService],
})
export class QueueApiModule extends ConfigurableModuleClass {}
