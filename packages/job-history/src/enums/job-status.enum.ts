import { describeEnumType } from "@nest-boot/graphql";

/* eslint-disable nest-boot/enum-member-naming -- BullMQ state tokens must round-trip through Redis and persisted job history unchanged. */
/** BullMQ job state values, shared by the entity and GraphQL API. */
export enum JobStatus {
  /** Job is waiting in the Redis prioritized set. */
  PRIORITIZED = "prioritized",
  /** No source job state could be recovered from Redis. */
  UNKNOWN = "unknown",
  /** Job is waiting to be processed, without a priority. */
  WAITING = "waiting",
  /** Job is actively being processed. */
  ACTIVE = "active",
  /** Job has completed successfully. */
  COMPLETED = "completed",
  /** Job has failed; it may be retried according to its retry policy. */
  FAILED = "failed",
  /** Job is delayed and will be processed later. */
  DELAYED = "delayed",
  /** Job is waiting for its child jobs to complete. */
  WAITING_CHILDREN = "waiting-children",
}
/* eslint-enable nest-boot/enum-member-naming */

describeEnumType(JobStatus, {
  name: "JobStatus",
  description:
    "Execution state of a background queue job synchronized from BullMQ.",
  valuesMap: {
    PRIORITIZED: {
      description: "Job is queued in the prioritized waiting set.",
    },
    UNKNOWN: {
      description: "No source job state could be recovered from Redis.",
    },
    WAITING: {
      description: "Job is queued and waiting for an available worker.",
    },
    ACTIVE: {
      description: "Job is currently being processed by a worker.",
    },
    COMPLETED: {
      description: "Job finished executing successfully.",
    },
    FAILED: {
      description:
        "Job execution failed; it may still be retried depending on its retry policy.",
    },
    DELAYED: {
      description: "Job is scheduled to run at a future timestamp.",
    },
    WAITING_CHILDREN: {
      description:
        "Parent job is waiting for all of its child jobs to complete.",
    },
  },
});
