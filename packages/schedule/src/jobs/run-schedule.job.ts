import { BaseJob, Job } from "@nest-boot/queue";
import { z } from "zod";

import { ScheduleQueue } from "../queues/schedule.queue.js";

@Job(ScheduleQueue, "run")
export class RunScheduleJob extends BaseJob {
  readonly payloadSchema = z.object({ name: z.string().min(1) });
}
