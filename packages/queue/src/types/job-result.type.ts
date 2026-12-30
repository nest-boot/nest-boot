import type { input, ZodType } from "zod";

import type { BaseJob } from "../jobs/base.job.js";

/** Original value returned by the processor and stored in Redis. */
export type JobResult<J extends BaseJob> = J extends {
  resultSchema: infer S extends ZodType;
}
  ? input<S>
  : ReturnType<() => void>;
