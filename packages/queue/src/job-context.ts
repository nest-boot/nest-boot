import type { Type } from "@nestjs/common";
import { type Job, type JobProgress, UnrecoverableError } from "bullmq";
import type { output } from "zod";

import type { BaseJob } from "./jobs/base.job.js";
import type { JobHeaders } from "./types/job-headers.type.js";

/**
 * Parsed input and controls for one processor attempt.
 * @template J - Job definition bound by the processor decorator.
 */
export class JobContext<J extends Type<BaseJob> = Type<BaseJob>> {
  readonly id: string;
  readonly name: string;
  readonly queueName: string;
  readonly attemptsMade: number;
  readonly maxAttempts: number;
  readonly updateProgress: (progress: JobProgress) => Promise<void>;

  /**
   * @param job - Native job held by the worker.
   * @param payload - Parsed output of the job schema for this attempt.
   * @param headers - Verified submission metadata.
   * @param signal - Worker cancellation signal.
   * @throws {UnrecoverableError} If the worker received a job without an ID.
   * @internal
   */
  constructor(
    job: Job,
    readonly payload: output<InstanceType<J>["payloadSchema"]>,
    readonly headers: JobHeaders,
    readonly signal?: AbortSignal,
  ) {
    if (!job.id) {
      throw new UnrecoverableError("Missing job ID");
    }
    this.id = job.id;
    this.name = job.name;
    this.queueName = job.queueName;
    this.attemptsMade = job.attemptsMade;
    this.maxAttempts = Math.max(1, job.opts.attempts ?? 1);
    this.updateProgress = job.updateProgress.bind(job);
  }
}
