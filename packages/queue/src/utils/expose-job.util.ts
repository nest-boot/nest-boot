import { type Job, UnrecoverableError } from "bullmq";
import type { z } from "zod";

import { JOB_CONTEXT_KEY as KEY } from "../queue.constants.js";
import { jobContextSchema as schema } from "../schemas/job-context.schema.js";
import { rejectReserved } from "./reject-reserved.util.js";

export const contexts = new WeakMap<Job, z.infer<typeof schema>>();

/**
 * Keeps the native job and methods while hiding transport metadata from callers.
 * @template T - Native queue result.
 * @param job - Job returned by BullMQ.
 * @returns A business-only view.
 * @internal
 */
export function exposeJob<T extends Job | undefined | null>(job: T): T {
  if (!job || contexts.has(job) || !job.data || typeof job.data !== "object") {
    return job;
  }
  const data = job.data as Record<string, unknown>;
  const hasContext = Object.hasOwn(data, KEY);
  if (hasContext) {
    const { [KEY]: value, ...business } = data;
    job.data = business;
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      throw new UnrecoverableError("Invalid job context");
    }
    contexts.set(job, parsed.data);
  }
  const update = job.updateData.bind(job);
  job.updateData = async (value: unknown) => {
    rejectReserved(value);
    const context = contexts.get(job);
    if (context?.auth) {
      throw new UnrecoverableError("Cannot modify an authorized job");
    }
    if (!context) {
      await update(value);
      return;
    }
    const pending = update({ ...(value as object), [KEY]: context });
    job.data = value;
    await pending;
  };
  return job;
}
