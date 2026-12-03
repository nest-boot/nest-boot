import { ConfigModule, ConfigService } from "@nest-boot/config";
import { QueueModule } from "@nest-boot/queue";
import { Logger, Module } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import type { ScheduleModuleOptions } from "./interfaces/schedule-module-options.interface.js";
import { ScheduleProcessor } from "./processors/schedule.processor.js";
import { MODULE_OPTIONS_TOKEN } from "./schedule.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./schedule.module-definition.js";
import { ScheduleQueue } from "./schedule.queue.js";
import { ScheduleRegistry } from "./schedule.registry.js";

/** Singleton core module hosting schedule registry, queue, and processor. */
@Module({
  imports: [ConfigModule, DiscoveryModule, QueueModule],
  providers: [
    Logger,
    ScheduleRegistry,
    ScheduleProcessor,
    ScheduleQueue,
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: (options?: ScheduleModuleOptions) => options ?? {},
    },
  ],
  exports: [MODULE_OPTIONS_TOKEN],
})
export class ScheduleCoreModule {}
