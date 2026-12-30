import { Injectable, type Type } from "@nestjs/common";

import type { JobContext } from "../job-context.js";
import type { BaseJob } from "../jobs/base.job.js";
import { PROCESSOR_JOB } from "../queue.constants.js";
import type { Equal } from "../types/equal.type.js";
import type { IsAny } from "../types/is-any.type.js";
import type { JobResult } from "../types/job-result.type.js";

/**
 * Binds a singleton handler to one job and checks its process signature.
 * @param job - Registered job class.
 * @returns Processor class decorator.
 */
export function Processor<J extends Type<BaseJob>>(job: J) {
  type Process = (job: JobContext<J>) => Promise<JobResult<InstanceType<J>>>;
  return <F extends Process>(
    target: Type<{ process: F }> &
      (Parameters<F> extends []
        ? unknown
        : Equal<Parameters<F>, [JobContext<J>]> extends true
          ? unknown
          : { readonly "process requires the declared JobContext": never }) &
      (IsAny<Awaited<ReturnType<F>>> extends true
        ? { readonly "process must not return any": never }
        : unknown),
  ): void => {
    Injectable()(target);
    Reflect.defineMetadata(PROCESSOR_JOB, job, target);
  };
}
