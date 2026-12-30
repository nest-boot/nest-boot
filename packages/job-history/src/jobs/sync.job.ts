import {
  BaseJob,
  Job,
  jobHeadersSchema,
  type JobProgress,
} from "@nest-boot/queue";
import { z } from "zod";

import { JobStatus } from "../enums/job-status.enum.js";
import { JobQueue } from "../queues/job.queue.js";

@Job(JobQueue)
export class SyncJob extends BaseJob {
  readonly payloadSchema = z.object({
    eventId: z.string().regex(/^\d+-\d+$/),
    snapshot: z.object({
      queue: z.string(),
      jobId: z.string(),
      name: z.string().optional(),
      payload: z.record(z.string(), z.unknown()).optional(),
      headers: jobHeadersSchema.optional(),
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
