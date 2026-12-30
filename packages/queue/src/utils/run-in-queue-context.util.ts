import { LANGUAGE, RequestContext, TIMEZONE } from "@nest-boot/request-context";
import { type ModuleRef, REQUEST as JOB_REF } from "@nestjs/core";
import { type Job as BullmqJob, UnrecoverableError } from "bullmq";

import type { JobAuthorization } from "../interfaces/job-authorization.interface.js";
import type { JobAuthorizationAttempt } from "../interfaces/job-authorization-attempt.interface.js";
import type { JobData } from "../interfaces/job-data.interface.js";
import type { JobHeaders } from "../types/job-headers.type.js";
import { jobAuthorizations } from "./register-job-authorization.util.js";
import { verifyJob } from "./verify-job.util.js";

/**
 * Runs one callback and its middleware in an independent queue context.
 * @param moduleRef - Nest application that owns the worker.
 * @param job - Job bound to the request context.
 * @param callback - Work to execute in the supplied context.
 * @param authorization - Local authorization policy, if required.
 * @param hasAuthorization - Detects unexpected identity on plain jobs.
 * @returns Handler result within the queue request context.
 * @internal
 */
export async function runInQueueContext<T>(
  moduleRef: ModuleRef,
  job: BullmqJob<JobData>,
  callback: (headers: JobHeaders) => T | Promise<T>,
  authorization?: JobAuthorization,
  hasAuthorization?: (headers: JobHeaders) => boolean,
): Promise<T> {
  const context = new RequestContext({
    id: job.id,
    moduleRef,
    type: "queue",
  });

  // Middleware needs the queue identity before authorization and schema parsing.
  context.set(JOB_REF, {
    id: job.id,
    name: job.name,
    queueName: job.queueName,
  });
  const { headers, auth } = verifyJob(job, authorization, hasAuthorization);
  if (headers.language) {
    context.set(LANGUAGE, headers.language);
  }
  if (headers.timezone) {
    context.set(TIMEZONE, headers.timezone);
  }

  if (!authorization || !auth) {
    return await RequestContext.run(() => callback(headers), context);
  }

  const attempt: JobAuthorizationAttempt = {
    provider: authorization,
    auth,
    state: "pending",
  };
  jobAuthorizations.set(context, attempt);
  return await RequestContext.run(() => {
    if (attempt.state !== "restored") {
      throw new UnrecoverableError("Missing job authorization middleware");
    }
    return callback(headers);
  }, context);
}
