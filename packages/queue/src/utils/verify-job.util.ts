import { type Job, UnrecoverableError } from "bullmq";

import type { JobAuthorization } from "../interfaces/job-authorization.interface.js";
import type { JobData } from "../interfaces/job-data.interface.js";
import { jobHeadersSchema } from "../schemas/job-headers.schema.js";
import type { JobHeaders } from "../types/job-headers.type.js";

/**
 * @param job - Native BullMQ job.
 * @param authorization - Local job policy.
 * @param hasAuthorization - Detects unexpected identity on plain jobs.
 * @returns Validated headers for the registered job definition.
 * @internal
 */
export function verifyJob(
  job: Job<JobData>,
  authorization?: JobAuthorization,
  hasAuthorization?: (headers: JobHeaders) => boolean,
) {
  const headers = jobHeadersSchema.safeParse(job.data?.headers);
  if (!headers.success) {
    throw new UnrecoverableError("Invalid job headers");
  }
  const auth = authorization?.select(headers.data);
  if (authorization ? !auth || !job.id : hasAuthorization?.(headers.data)) {
    throw new UnrecoverableError("Job authorization mismatch");
  }
  return { headers: headers.data, auth };
}
