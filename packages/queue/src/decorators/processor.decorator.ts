import { Injectable, type Type } from "@nestjs/common";

import type { BaseJob } from "../jobs/base.job.js";
import { PROCESSOR_JOB } from "../queue.constants.js";
import type { Equal } from "../types/equal.type.js";
import type { IsAny } from "../types/is-any.type.js";
import type { JobExecution } from "../types/job-execution.type.js";

/**
 * Binds a singleton handler to one job and checks its process signature.
 * @param job - Registered job class.
 * @returns Processor class decorator.
 */
export function Processor<J extends Type<BaseJob>>(job: J) {
  type Execution = JobExecution<J>;
  type Process = (
    job: Execution,
    token?: string,
    signal?: AbortSignal,
  ) => Promise<Execution["returnvalue"]>;
  return <F extends Process>(
    target: Type<{ process: F }> &
      (Parameters<F> extends []
        ? unknown
        : Equal<Parameters<F>[0], Execution> extends true
          ? unknown
          : { readonly "process requires the declared JobExecution": never }) &
      (IsAny<Awaited<ReturnType<F>>> extends true
        ? { readonly "process must not return any": never }
        : unknown),
  ): void => {
    Injectable()(target);
    Reflect.defineMetadata(PROCESSOR_JOB, job, target);
  };
}
