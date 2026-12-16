import { RequestContext } from "@nest-boot/request-context";
import { type ModuleRef, REQUEST as JOB_REF } from "@nestjs/core";
import type { Job as BullmqJob } from "bullmq";

/**
 * Runs one callback and its middleware in an independent queue context.
 * @param moduleRef - Nest application that owns the worker.
 * @param job - Job bound to the request context.
 * @param callback - Work to execute in the supplied context.
 * @returns Handler result within the queue request context.
 * @internal
 */
export async function runInQueueContext<T>(
  moduleRef: ModuleRef,
  job: BullmqJob,
  callback: () => T | Promise<T>,
): Promise<T> {
  const context = new RequestContext({
    id: job.id,
    moduleRef,
    type: "queue",
  });

  context.set(JOB_REF, job);

  return await RequestContext.run(callback, context);
}
