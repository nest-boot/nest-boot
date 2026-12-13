import { ConfigModule, ConfigService } from "@nest-boot/config";
import { QueueModule, type QueueOptions } from "@nest-boot/queue";
import { Logger, Module } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import { RunScheduleJob } from "./jobs/run-schedule.job.js";
import { RunScheduleProcessor } from "./processors/run-schedule.processor.js";
import { ScheduleQueue } from "./queues/schedule.queue.js";
import { MODULE_OPTIONS_TOKEN } from "./schedule.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./schedule.module-definition.js";
import { ScheduleRegistry } from "./schedule.registry.js";

/** Singleton core module hosting schedule registry, queue, and processor. */
@Module({
  imports: [ConfigModule, DiscoveryModule, QueueModule],
  providers: [
    Logger,
    ScheduleRegistry,
    RunScheduleProcessor,
    ScheduleQueue,
    RunScheduleJob,
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: (
        options: QueueOptions | undefined,
        configService: ConfigService,
      ): QueueOptions => {
        const rawOptions = options ?? {};
        const schedulePrefix = configService
          .get<string>("SCHEDULE_QUEUE_PREFIX")
          ?.trim();
        const queuePrefix = configService.get<string>("QUEUE_PREFIX")?.trim();
        const prefix =
          rawOptions.prefix ??
          (schedulePrefix !== undefined && schedulePrefix !== ""
            ? schedulePrefix
            : undefined) ??
          (queuePrefix !== undefined && queuePrefix !== ""
            ? queuePrefix
            : undefined);
        return {
          ...rawOptions,
          ...(prefix !== undefined ? { prefix } : {}),
        };
      },
    },
  ],
})
export class ScheduleCoreModule {}
