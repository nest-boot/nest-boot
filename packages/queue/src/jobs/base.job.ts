import type { Type } from "@nestjs/common";
import type {
  JobSchedulerTemplateOptions,
  JobsOptions,
  RepeatOptions,
} from "bullmq";
import { v7 as uuidv7 } from "uuid";
import type { input, ZodObject, ZodType } from "zod";

import { JOB_NAME, QUEUE_REF } from "../queue.constants.js";
import type { BaseQueue } from "../queues/base.queue.js";
import type { JobExecution } from "../types/job-execution.type.js";

interface BulkItem<D> {
  data: D;
  opts?: JobsOptions;
}

/** Typed producer and validation contract for one Redis job name. */
export abstract class BaseJob {
  abstract readonly dataSchema: ZodObject;
  readonly resultSchema?: ZodType;
  readonly queue!: BaseQueue;

  /**
   * Configures defaults for submissions of this job.
   * @param defaultJobOptions - Submission options that override queue defaults.
   */
  constructor(private readonly defaultJobOptions?: JobsOptions) {}

  /** @returns The stable job name stored in Redis. */
  get name(): string {
    const name = Reflect.getMetadata(JOB_NAME, this.constructor) as
      | string
      | undefined;
    if (!name) {
      throw new Error(`Job class "${this.constructor.name}" requires @Job().`);
    }
    return name;
  }

  private submissionOptions(opts?: JobsOptions): JobsOptions {
    return {
      ...this.defaultJobOptions,
      ...opts,
      jobId: opts?.jobId ?? this.defaultJobOptions?.jobId ?? uuidv7(),
    };
  }

  /**
   * Validates and enqueues one job.
   * @param data - Original job payload.
   * @param opts - Options overriding job defaults.
   * @returns The stored job.
   */
  async add<J extends BaseJob>(
    this: J,
    data: input<J["dataSchema"]>,
    opts?: JobsOptions,
  ): Promise<JobExecution<Type<J>>> {
    await this.dataSchema.parseAsync(data);
    return await this.queue[QUEUE_REF].add(
      this.name,
      data,
      this.submissionOptions(opts),
    );
  }

  /**
   * Validates the entire batch before submitting it to Redis.
   * @param jobs - Payloads and optional per-item options.
   * @returns Stored jobs in input order.
   */
  async addBulk<J extends BaseJob>(
    this: J,
    jobs: readonly BulkItem<input<J["dataSchema"]>>[],
  ): Promise<JobExecution<Type<J>>[]> {
    await Promise.all(jobs.map(({ data }) => this.dataSchema.parseAsync(data)));
    return await this.queue[QUEUE_REF].addBulk(
      jobs.map(({ data, opts }) => ({
        name: this.name,
        data,
        opts: this.submissionOptions(opts),
      })),
    );
  }

  /**
   * Creates or updates a repeating job template.
   * @param id - Stable scheduler identifier.
   * @param repeat - Repeat pattern or interval.
   * @param data - Original payload.
   * @param opts - Job options for scheduled executions.
   * @returns The next scheduled job, or undefined when the schedule has no next execution.
   */
  async upsertJobScheduler<J extends BaseJob>(
    this: J,
    id: string,
    repeat: Omit<RepeatOptions, "key">,
    data: input<J["dataSchema"]>,
    opts?: JobSchedulerTemplateOptions,
  ): Promise<JobExecution<Type<J>> | undefined> {
    await this.dataSchema.parseAsync(data);
    return await this.queue[QUEUE_REF].upsertJobScheduler(id, repeat, {
      name: this.name,
      data,
      opts: { ...this.defaultJobOptions, ...opts },
    });
  }
}
