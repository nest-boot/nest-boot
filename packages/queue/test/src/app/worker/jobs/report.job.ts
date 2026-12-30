import { BaseJob, Job } from "@nest-boot/queue";
import { z } from "zod";

import { ReportsQueue } from "../reports.queue.js";

@Job(ReportsQueue, "report")
export class ReportJob extends BaseJob {
  readonly payloadSchema = z.object({
    delay: z.number().optional(),
    userId: z.string().optional(),
  });
  readonly resultSchema = z.string();
}
