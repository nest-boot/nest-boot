import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./schedule.module-definition.js";
import { ScheduleCoreModule } from "./schedule-core.module.js";

/**
 * Job scheduling module powered by BullMQ.
 *
 * Provides cron-like job scheduling using BullMQ queues.
 * Supports decorator-based schedule registration and configurable concurrency.
 */
@Module({
  imports: [ScheduleCoreModule],
  exports: [ScheduleCoreModule],
})
export class ScheduleModule extends ConfigurableModuleClass {}
