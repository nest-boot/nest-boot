import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./schedule.module-definition.js";
import { ScheduleCoreModule } from "./schedule-core.module.js";

/** Registers cron and interval methods with the application queue. */
@Module({
  imports: [ScheduleCoreModule],
  exports: [ScheduleCoreModule],
})
export class ScheduleModule extends ConfigurableModuleClass {}
