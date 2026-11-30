import { BaseQueue, Queue } from "@nest-boot/queue";
import { Inject } from "@nestjs/common";
import { z } from "zod";

import type { ScheduleModuleOptions } from "./interfaces/schedule-module-options.interface.js";
import { SCHEDULE_QUEUE_NAME } from "./schedule.constants.js";
import { MODULE_OPTIONS_TOKEN } from "./schedule.module-definition.js";

/** Internal queue shared by the scheduler and its consumer. */
@Queue(SCHEDULE_QUEUE_NAME)
export class ScheduleQueue extends BaseQueue {
  readonly jobSchemas = {
    run: { data: z.object({ name: z.string().min(1) }) },
  };

  constructor(@Inject(MODULE_OPTIONS_TOKEN) options: ScheduleModuleOptions) {
    const queueOptions = { ...options };
    delete queueOptions.concurrency;
    super(queueOptions);
  }
}
