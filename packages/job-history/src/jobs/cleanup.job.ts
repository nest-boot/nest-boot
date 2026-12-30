import { BaseJob, Job } from "@nest-boot/queue";
import { z } from "zod";

import { JobQueue } from "../queues/job.queue.js";

@Job(JobQueue)
export class CleanupJob extends BaseJob {
  readonly payloadSchema = z.object({});
}
