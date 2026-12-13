import { BaseQueue, Queue, type QueueOptions } from "@nest-boot/queue";
import { Inject } from "@nestjs/common";

import {
  MODULE_OPTIONS_TOKEN,
  SCHEDULE_QUEUE_NAME,
} from "../schedule.constants.js";

/** Internal queue shared by the scheduler and its consumer. */
@Queue(SCHEDULE_QUEUE_NAME)
export class ScheduleQueue extends BaseQueue {
  constructor(@Inject(MODULE_OPTIONS_TOKEN) options: QueueOptions) {
    super(options);
  }
}
