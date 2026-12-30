import { RequestContext } from "@nest-boot/request-context";
import {
  type BeforeApplicationShutdown,
  Injectable,
  type InjectionToken,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleInit,
  type Type,
} from "@nestjs/common";
import { DiscoveryService, ModuleRef, REQUEST as JOB_REF } from "@nestjs/core";
import {
  type Job as BullmqJob,
  QueueEvents as BullmqQueueEvents,
  UnrecoverableError,
  Worker as BullmqWorker,
} from "bullmq";

import type { JobAuthorization } from "./interfaces/job-authorization.interface.js";
import type { JobData } from "./interfaces/job-data.interface.js";
import { JobContext } from "./job-context.js";
import { BaseJob } from "./jobs/base.job.js";
import {
  HAS_JOB_AUTHORIZATION,
  JOB_NAME,
  PROCESSOR_JOB,
  QUEUE_EVENTS_REF,
  QUEUE_NAME,
  QUEUE_REF,
  WORKER_REF,
} from "./queue.constants.js";
import { BaseQueue } from "./queues/base.queue.js";
import type { JobHeaders } from "./types/job-headers.type.js";
import { runInQueueContext } from "./utils/run-in-queue-context.util.js";
import { verifyJob } from "./utils/verify-job.util.js";

interface Handler {
  process(job: JobContext): Promise<unknown>;
}
interface JobBinding {
  definition: BaseJob;
  handler?: Handler;
}
interface QueueBinding {
  queue: BaseQueue;
  jobs: Map<string, JobBinding>;
}

/** Discovers singleton processors and manages their Worker lifecycle. */
@Injectable()
export class QueueManager
  implements OnModuleInit, OnApplicationBootstrap, BeforeApplicationShutdown
{
  private readonly logger = new Logger(QueueManager.name);
  private readonly workers = new Set<BullmqWorker>();
  private readonly queues = new Map<string, BaseQueue>();
  private definitions = new Map<BaseQueue, QueueBinding>();
  private bindings: QueueBinding[] = [];
  private startup?: Promise<string[]>;
  private shutdown?: Promise<void>;
  private readonly lifetime: Promise<void>;
  private resolveStop!: () => void;
  private fail!: (error: unknown) => void;
  private stopping = false;
  private started = false;
  private initialized = false;

  constructor(
    private readonly discoveryService: DiscoveryService,
    private readonly moduleRef: ModuleRef,
  ) {
    this.lifetime = new Promise<void>((resolve, reject) => {
      this.resolveStop = resolve;
      this.fail = reject;
    });
    // A loop may fail before the foreground command starts awaiting it.
    void this.lifetime.catch(() => undefined);
  }

  /** @returns Shutdown notification, rejecting on fatal worker or listener failure. */
  waitForStop(): Promise<void> {
    return this.lifetime;
  }

  /** @returns The validated singleton queues registered in this application. */
  getQueues(): readonly BaseQueue[] {
    this.onModuleInit();
    return [...this.queues.values()];
  }

  /**
   * @param job - A queue job returned by the local provider.
   * @returns Original input with verified submission headers.
   */
  getJobData(job: BullmqJob<JobData>): JobData {
    const queue = this.queues.get(job.queueName);
    const definition =
      queue && this.definitions.get(queue)?.jobs.get(job.name)?.definition;
    if (!definition || queue?.qualifiedName !== job.queueQualifiedName) {
      throw new UnrecoverableError(
        "Job does not belong to a registered queue and job definition",
      );
    }
    return {
      payload: job.data.payload,
      headers: verifyJob(
        job,
        definition.authorization,
        queue[HAS_JOB_AUTHORIZATION],
      ).headers,
    };
  }

  /** Starts event readers even in applications without running Workers. */
  async onApplicationBootstrap(): Promise<void> {
    const queues = this.getQueues();
    for (const queue of queues) {
      void queue.queueEvents.run().catch((error: unknown) => {
        this.logger.error(error);
        this.fail(error);
      });
    }
    await Promise.all(
      queues.map((queue) => queue.queueEvents.waitUntilReady()),
    );
  }

  onModuleInit(): void {
    if (this.initialized) {
      return;
    }
    const jobs = new Map<InjectionToken, JobBinding>();
    const bindings = new Map<BaseQueue, QueueBinding>();
    const providers = new Set<JobAuthorization>();
    const handlers: { token: Type<BaseJob>; handler: Handler }[] = [];
    for (const provider of this.discoveryService.getProviders()) {
      if (provider.isAlias && !(provider.instance instanceof BaseJob)) {
        continue;
      }
      const target = (
        !provider.metatype || provider.inject
          ? (provider.instance?.constructor ?? provider.token)
          : provider.metatype
      ) as Type | undefined;
      if (typeof target !== "function") {
        continue;
      }
      const instance = provider.instance as unknown;
      const processorJob = Reflect.getMetadata(PROCESSOR_JOB, target) as
        | Type<BaseJob>
        | undefined;
      const isQueue = Reflect.hasMetadata(QUEUE_NAME, target);
      const isJob =
        Reflect.hasMetadata(JOB_NAME, target) ||
        target.prototype instanceof BaseJob;
      if (!isQueue && !isJob && !processorJob) {
        continue;
      }
      if (
        !provider.isDependencyTreeStatic() ||
        provider.isTransient ||
        !instance
      ) {
        throw new Error(
          `"${target.name}" must be a singleton ${isQueue ? "BaseQueue" : isJob ? "BaseJob" : "Processor"} provider.`,
        );
      }
      if (instance instanceof BaseQueue) {
        const previous = this.queues.get(instance.name);
        if (previous && previous !== instance) {
          throw new Error(`Queue "${instance.name}" has multiple providers.`);
        }
        this.queues.set(instance.name, instance);
      } else if (instance instanceof BaseJob) {
        if (instance.authorization) {
          providers.add(instance.authorization);
        }
        const queue = instance.queue;
        if (!queue) {
          throw new Error(
            `Job "${target.name}" requires its queue in module providers.`,
          );
        }
        const binding = bindings.get(queue) ?? {
          queue,
          jobs: new Map<string, JobBinding>(),
        };
        const job = binding.jobs.get(instance.name) ?? { definition: instance };
        if (job.definition !== instance) {
          throw new Error(
            `Duplicate job "${instance.name}" in queue "${queue.name}".`,
          );
        }
        if (typeof provider.token === "function") {
          if (jobs.has(provider.token) && jobs.get(provider.token) !== job) {
            throw new Error(
              `Job "${provider.token.name}" has multiple providers.`,
            );
          }
          jobs.set(provider.token, job);
        }
        binding.jobs.set(instance.name, job);
        bindings.set(queue, binding);
      } else if (processorJob) {
        handlers.push({ token: processorJob, handler: instance as Handler });
      }
    }
    for (const { token, handler } of handlers) {
      const job = jobs.get(token);
      if (!job) {
        throw new Error(
          `Processor requires ${token.name} in module providers.`,
        );
      }
      if (job.handler && job.handler !== handler) {
        throw new Error(`Job "${token.name}" has multiple processors.`);
      }
      job.handler = handler;
    }
    for (const queue of bindings.keys()) {
      if (this.queues.get(queue.name) !== queue) {
        throw new Error(
          `Queue "${queue.name}" must be registered in module providers.`,
        );
      }
    }
    this.definitions = bindings;
    this.bindings = [...bindings.values()].filter(({ jobs }) =>
      [...jobs.values()].some((job) => job.handler),
    );
    // Recognize unexpected identity on plain jobs without interpreting provider-specific fields.
    const policies = [...providers];
    const hasAuthorization = (headers: JobHeaders) =>
      policies.some((provider) => provider.select(headers));
    for (const queue of this.queues.values()) {
      queue[HAS_JOB_AUTHORIZATION] = hasAuthorization;
      queue[QUEUE_REF].on("error", (error) => {
        this.logger.error(error);
      });
      const events = new BullmqQueueEvents(queue.name, {
        connection: queue.opts.connection,
        prefix: queue.opts.prefix,
        skipVersionCheck: queue.opts.skipVersionCheck,
        skipWaitingForReady: queue.opts.skipWaitingForReady,
        autorun: false,
      });
      events.on("error", (error) => {
        this.logger.error(error);
      });
      queue[QUEUE_EVENTS_REF] = events;
    }
    this.initialized = true;
  }

  /**
   * Starts consumers for the selected registered queues.
   * @param queueNames - Queue names; omit to run all registered consumers.
   * @returns Names of queues with active consumers.
   */
  start(queueNames?: readonly string[]): Promise<string[]> {
    if (this.stopping) {
      return Promise.reject(new Error("Queue consumers are shutting down."));
    }
    if (this.startup) {
      return Promise.reject(
        new Error("Queue consumers have already been started."),
      );
    }
    const selected = queueNames?.length ? new Set(queueNames) : undefined;
    for (const name of selected ?? []) {
      if (!this.queues.has(name)) {
        return Promise.reject(
          new Error(
            `Unknown queue "${name}". Available queues: ${[...this.queues.keys()].join(", ")}.`,
          ),
        );
      }
    }
    const bindings = this.bindings.filter(
      ({ queue }) => !selected || selected.has(queue.name),
    );
    if (!bindings.length) {
      return Promise.resolve([]);
    }
    for (const { queue, jobs } of bindings) {
      for (const [name, job] of jobs) {
        if (!job.handler) {
          return Promise.reject(
            new Error(
              `Missing processor for job "${name}" in queue "${queue.name}".`,
            ),
          );
        }
      }
    }
    this.startup = this.startBindings(bindings);
    return this.startup;
  }

  private async startBindings(bindings: QueueBinding[]): Promise<string[]> {
    try {
      for (const { jobs, queue } of bindings) {
        const worker = new BullmqWorker<JobData>(
          queue.name,
          async (job, _token, signal) => {
            const entry = jobs.get(job.name);
            if (!entry?.handler) {
              throw new UnrecoverableError(
                `Unknown job "${job.name}" in queue "${queue.name}".`,
              );
            }
            const { definition, handler } = entry;
            return await runInQueueContext(
              this.moduleRef,
              job,
              async (headers) => {
                const payload = await definition.payloadSchema.parseAsync(
                  job.data.payload,
                );
                const context = new JobContext(job, payload, headers, signal);
                RequestContext.set(JobContext, context);
                RequestContext.set(JOB_REF, context);
                const result = await handler.process(context);
                if (definition.resultSchema) {
                  await definition.resultSchema.parseAsync(result);
                } else if (result !== undefined) {
                  throw new TypeError(
                    `Job "${job.name}" does not declare a result schema.`,
                  );
                }
                return result;
              },
              definition.authorization,
              queue[HAS_JOB_AUTHORIZATION],
            );
          },
          { ...queue.opts, autorun: false },
        );
        queue[WORKER_REF] = worker;
        this.workers.add(worker);
        worker.on("error", (error) => {
          this.logger.error(error);
        });
      }
      await Promise.race([
        Promise.all([...this.workers].map((worker) => worker.waitUntilReady())),
        this.lifetime,
      ]);
      if (this.stopping) {
        return [];
      }
      for (const worker of this.workers) {
        void worker.run().catch((error: unknown) => {
          this.logger.error(error);
          this.fail(error);
        });
      }
      this.started = true;
      return bindings.map(({ queue }) => queue.name);
    } catch (error) {
      this.shutdown ??= this.closeTransports();
      await this.shutdown;
      throw error;
    }
  }

  /**
   * Drains selected Workers without closing their queues or event readers.
   * @param queueNames - Names to stop; omit to drain every Worker.
   */
  async stop(queueNames?: readonly string[]): Promise<void> {
    const selected = queueNames ? new Set(queueNames) : undefined;
    const workers = [...this.workers].filter(
      (worker) => !selected || selected.has(worker.name),
    );
    const results = await Promise.allSettled(
      workers.map(async (worker) => {
        try {
          await worker.close(!this.started);
        } finally {
          this.workers.delete(worker);
          const queue = this.queues.get(worker.name);
          if (queue) {
            queue[WORKER_REF] = undefined;
          }
        }
      }),
    );
    this.throwCloseFailures(results);
  }

  private throwCloseFailures(results: PromiseSettledResult<unknown>[]): void {
    const failures = results
      .filter((result) => result.status === "rejected")
      .map((result) => result.reason);
    if (failures.length === 1) {
      throw failures[0];
    }
    if (failures.length) {
      throw new AggregateError(failures, "Failed to close queue transports.");
    }
  }

  private async closeTransports(): Promise<void> {
    const results: PromiseSettledResult<unknown>[] = await Promise.allSettled([
      this.stop(),
    ]);
    results.push(
      ...(await Promise.allSettled(
        [...this.queues.values()].map(async (queue) => {
          try {
            await queue[QUEUE_EVENTS_REF]?.close();
          } finally {
            queue[QUEUE_EVENTS_REF] = undefined;
          }
        }),
      )),
    );
    this.throwCloseFailures(results);
  }

  /** Drains remaining Workers after extensions have flushed their event handling. */
  async beforeApplicationShutdown(): Promise<void> {
    this.stopping = true;
    this.resolveStop();
    this.shutdown ??= this.closeTransports();
    await this.shutdown;
  }
}
