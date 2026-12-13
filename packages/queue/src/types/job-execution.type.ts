import type { Type } from "@nestjs/common";
import type { Job } from "bullmq";
import type { input, ZodType } from "zod";

import type { BaseJob } from "../jobs/base.job.js";

type Result<J extends BaseJob> = J extends {
  resultSchema: infer S extends ZodType;
}
  ? input<S>
  : ReturnType<() => void>;

/** Native BullMQ execution with the job class's original input and result types. */
export type JobExecution<J extends Type<BaseJob>> = Job<
  input<InstanceType<J>["dataSchema"]>,
  Result<InstanceType<J>>
>;
