import type { Job } from "../entities/job.entity.js";

/** Stream identity and only the snapshot fields supplied by a queue event. */
export type JobEventData = Pick<
  Job,
  "queue" | "jobId" | "lastEventMs" | "lastEventSeq"
> &
  Partial<
    Pick<
      Job,
      | "name"
      | "data"
      | "status"
      | "progress"
      | "returnValue"
      | "failedReason"
      | "createdAt"
      | "startedAt"
      | "finishedAt"
    >
  >;
