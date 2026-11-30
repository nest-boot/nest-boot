import { BaseProcessor, type Job, Processor } from "@nest-boot/queue";
import { Inject, Optional } from "@nestjs/common";
import { UnrecoverableError } from "bullmq";

import type { ScheduleModuleOptions } from "../interfaces/schedule-module-options.interface.js";
import { MODULE_OPTIONS_TOKEN } from "../schedule.module-definition.js";
import { ScheduleQueue } from "../schedule.queue.js";
import { ScheduleRegistry } from "../schedule.registry.js";

@Processor(ScheduleQueue)
export class ScheduleProcessor extends BaseProcessor {
  constructor(
    private readonly scheduleRegistry: ScheduleRegistry,
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    options?: ScheduleModuleOptions,
  ) {
    super({ concurrency: options?.concurrency ?? 1 });
  }

  async processRun(job: Job<ScheduleQueue, "run">) {
    const schedule = this.scheduleRegistry.get(job.data.name);
    if (!schedule) {
      throw new UnrecoverableError(
        `No schedule handler for job "${job.data.name}".`,
      );
    }
    await schedule.handler();
  }
}
