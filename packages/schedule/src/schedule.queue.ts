import { BaseQueue, Queue } from "@nest-boot/queue";
import { Inject } from "@nestjs/common";
import { z } from "zod";

import type { ScheduleModuleOptions } from "./interfaces/schedule-module-options.interface.js";
import {
  MODULE_OPTIONS_TOKEN,
  SCHEDULE_QUEUE_NAME,
} from "./schedule.constants.js";

/** Internal queue shared by the scheduler and its consumer. */
@Queue(SCHEDULE_QUEUE_NAME)
export class ScheduleQueue extends BaseQueue {
  readonly jobSchemas = {
    run: { data: z.object({ name: z.string().min(1) }) },
  };

  constructor(@Inject(MODULE_OPTIONS_TOKEN) options: ScheduleModuleOptions) {
    const queueOptions = { ...options };
    delete queueOptions.concurrency;
    const schedulePrefix = process.env.SCHEDULE_QUEUE_PREFIX?.trim();
    const queuePrefix = process.env.QUEUE_PREFIX?.trim();
    const prefix =
      queueOptions.prefix ??
      (schedulePrefix !== undefined && schedulePrefix !== ""
        ? schedulePrefix
        : undefined) ??
      (queuePrefix !== undefined && queuePrefix !== ""
        ? queuePrefix
        : undefined);
    if (prefix !== undefined) {
      queueOptions.prefix = prefix;
    }
    super(queueOptions);
  }
}
