import type { BaseQueue } from "../queues/base.queue.js";
import type { Job } from "./job.type.js";
import type { JobName } from "./job-name.type.js";
import type { JobResult } from "./job-result.type.js";
import type { MethodError } from "./method-error.type.js";
import type { ProcessMethodName } from "./process-method-name.type.js";

export type NamedMethodErrors<P, Q extends BaseQueue> = {
  [N in JobName<Q>]: ProcessMethodName<N> extends keyof P
    ? MethodError<
        P[ProcessMethodName<N>],
        Job<Q, N>,
        JobResult<Q, N>,
        ProcessMethodName<N>
      >
    : `Missing required method ${ProcessMethodName<N>}`;
}[JobName<Q>];
