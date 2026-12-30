import { type Job, UnrecoverableError } from "bullmq";

import type { JobAuthorization } from "../interfaces/job-authorization.interface.js";
import type { JobData } from "../interfaces/job-data.interface.js";
import { jobHeadersSchema } from "../schemas/job-headers.schema.js";

/**
 * @param job - Native BullMQ job.
 * @param authorization - Local job policy.
 * @returns Validated headers for the registered job definition.
 * @internal
 */
export function verifyJob(job: Job<JobData>, authorization?: JobAuthorization) {
  const headers = jobHeadersSchema.safeParse(job.data?.headers);
  if (!headers.success) {
    throw new UnrecoverableError("Invalid job headers");
  }
  if (!!authorization !== !!headers.data.auth || (authorization && !job.id)) {
    throw new UnrecoverableError("Job authorization mismatch");
  }
  return headers.data;
}
