import type {
  Job as QueueJob,
  JobSchedulerTemplateOptions,
  JobsOptions,
  RepeatOptions,
} from "bullmq";
import { v7 as uuidv7 } from "uuid";
import type { input, ZodObject, ZodType } from "zod";

import type { JobAuthorization } from "../interfaces/job-authorization.interface.js";
import type { JobData } from "../interfaces/job-data.interface.js";
import type { JobScheduleOptions } from "../interfaces/job-schedule-options.interface.js";
import { JOB_NAME, QUEUE_REF } from "../queue.constants.js";
import type { BaseQueue } from "../queues/base.queue.js";
import type { JobHeaders } from "../types/job-headers.type.js";
import type { JobResult } from "../types/job-result.type.js";
import { captureJobHeaders } from "../utils/capture-job-headers.util.js";
import { protectJob } from "../utils/protect-job.util.js";

type SubmittedJob<J extends BaseJob> = QueueJob<
  JobData<input<J["payloadSchema"]>>,
  JobResult<J>
>;

interface BulkItem<Payload> {
  payload: Payload;
  opts?: JobsOptions;
}

/** Typed producer and validation contract for one Redis job name. */
export abstract class BaseJob {
  abstract readonly payloadSchema: ZodObject;
  readonly resultSchema?: ZodType;
  readonly authorization?: JobAuthorization;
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

  private submissionOptions(opts?: JobsOptions) {
    return {
      ...this.defaultJobOptions,
      ...opts,
      jobId: opts?.jobId ?? this.defaultJobOptions?.jobId ?? uuidv7(),
    };
  }

  private async snapshot(
    payload: Record<string, unknown>,
    headers: JobHeaders,
  ) {
    // Validate the JSON that BullMQ will receive, preserving the input before Zod transforms.
    const snapshot = JSON.parse(JSON.stringify(payload)) as Record<
      string,
      unknown
    >;
    await this.payloadSchema.parseAsync(snapshot);
    return { payload: snapshot, headers };
  }

  private async prepare(
    payload: Record<string, unknown>,
    headers: JobHeaders,
    options?: JobsOptions,
  ) {
    const opts = this.submissionOptions(options);
    if (this.authorization && ("repeat" in opts || opts.repeatJobKey)) {
      throw new TypeError("Cannot repeat an authorized job");
    }
    return {
      name: this.name,
      opts,
      data: await this.snapshot(payload, headers),
    };
  }

  /**
   * Validates and enqueues one job.
   * @param payload - Original job payload.
   * @param opts - Options overriding job defaults.
   * @returns The stored job.
   */
  async add<J extends BaseJob>(
    this: J,
    payload: input<J["payloadSchema"]>,
    opts?: JobsOptions,
  ): Promise<SubmittedJob<J>> {
    const headers = captureJobHeaders(this.authorization);
    const item = await this.prepare(payload, headers, opts);
    return protectJob(
      await this.queue[QUEUE_REF].add(item.name, item.data, item.opts),
      !!this.authorization,
    );
  }

  /**
   * Validates the entire batch before submitting it to Redis.
   * @param jobs - Payloads and optional per-item options.
   * @returns Stored jobs in input order.
   */
  async addBulk<J extends BaseJob>(
    this: J,
    jobs: readonly BulkItem<input<J["payloadSchema"]>>[],
  ): Promise<SubmittedJob<J>[]> {
    if (!jobs.length) {
      return [];
    }
    const headers = captureJobHeaders(this.authorization);
    const items = await Promise.all(
      jobs.map(({ payload, opts }) => this.prepare(payload, headers, opts)),
    );
    if (
      this.authorization &&
      new Set(items.map(({ opts }) => opts.jobId)).size !== items.length
    ) {
      throw new TypeError("Duplicate authorized job ID");
    }
    return (await this.queue[QUEUE_REF].addBulk(items)).map((job) =>
      protectJob(job, !!this.authorization),
    );
  }

  /**
   * Registers a recurring job under a stable ID.
   * @param id - Schedule identifier within the queue.
   * @param options - Cron or interval rule and per-execution job options.
   * @param payload - Input submitted on each execution.
   */
  async schedule<J extends BaseJob>(
    this: J,
    id: string,
    options: JobScheduleOptions,
    payload: input<J["payloadSchema"]>,
  ): Promise<void> {
    const { type, value, timezone = "UTC", ...opts } = options;
    await this.upsertJobScheduler(
      id,
      {
        tz: timezone,
        ...(type === "cron"
          ? { pattern: String(value) }
          : { every: Number(value) }),
      },
      payload,
      opts,
    );
  }

  /**
   * Creates or updates a repeating job template.
   * @param id - Stable scheduler identifier.
   * @param repeat - Repeat pattern or interval.
   * @param payload - Original payload.
   * @param opts - Job options for scheduled executions.
   * @returns The next scheduled job, or undefined when the schedule has no next execution.
   */
  async upsertJobScheduler<J extends BaseJob>(
    this: J,
    id: string,
    repeat: Omit<RepeatOptions, "key">,
    payload: input<J["payloadSchema"]>,
    opts?: JobSchedulerTemplateOptions,
  ): Promise<SubmittedJob<J> | undefined> {
    if (this.authorization) {
      throw new TypeError("Cannot schedule an authorized job");
    }
    const data = await this.snapshot(payload, captureJobHeaders());
    return protectJob(
      await this.queue[QUEUE_REF].upsertJobScheduler(id, repeat, {
        name: this.name,
        data,
        opts: { ...this.defaultJobOptions, ...opts },
      }),
    );
  }
}
