import { BaseJob, Job } from "@nest-boot/queue";
import type { JobProgress } from "bullmq";
import { z } from "zod";

import { JobStatus } from "../enums/job-status.enum.js";
import { JobQueue } from "../queues/job.queue.js";

@Job(JobQueue)
export class SyncJob extends BaseJob {
  readonly dataSchema = z.object({
    eventId: z.string().regex(/^\d+-\d+$/),
    data: z.object({
      queue: z.string(),
      jobId: z.string(),
      name: z.string().optional(),
      data: z.record(z.string(), z.unknown()).optional(),
      status: z.enum(JobStatus).optional(),
      progress: z
        .custom<JobProgress>(
          (value) =>
            typeof value === "number" ||
            typeof value === "string" ||
            typeof value === "boolean" ||
            (typeof value === "object" && value !== null),
        )
        .nullish(),
      returnValue: z.unknown().optional(),
      failedReason: z.string().nullish(),
      createdAt: z.number().int().nonnegative().optional(),
      startedAt: z.number().int().nonnegative().nullish(),
      finishedAt: z.number().int().nonnegative().nullish(),
    }),
  });
}
