import { type Job, UnrecoverableError } from "bullmq";

import type { JobData } from "../interfaces/job-data.interface.js";

/**
 * Preserves the original headers on native job updates.
 * @template T - Native queue result.
 * @param job - Job returned by BullMQ.
 * @returns The native job with submission metadata protected.
 * @internal
 */
export function protectJob<T extends Job<JobData> | undefined | null>(
  job: T,
): T {
  if (!job) {
    return job;
  }
  const { language, timezone, auth } = job.data.headers;
  const update = job.updateData.bind(job);
  job.updateData = async ({ payload }) => {
    if (auth) {
      throw new UnrecoverableError("Cannot modify an authorized job");
    }
    await update({ payload, headers: { language, timezone } });
  };
  return job;
}
