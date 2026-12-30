import { Inject, type OnApplicationShutdown, Optional } from "@nestjs/common";
import {
  type JobType,
  Queue as BullmqQueue,
  type QueueEvents as BullmqQueueEvents,
  type Worker,
} from "bullmq";

import type { QueueOptions } from "../interfaces/queue-options.interface.js";
import {
  QUEUE_EVENTS_REF,
  QUEUE_OPTIONS_BINDER,
  QUEUE_REF,
  WORKER_REF,
} from "../queue.constants.js";
import { exposeJob } from "../utils/expose-job.util.js";
import { getQueueName } from "../utils/get-queue-name.util.js";

/** Redis queue with shared producer and Worker options and managed shutdown. */
export abstract class BaseQueue implements OnApplicationShutdown {
  private static readonly pendingModuleOptions = new WeakMap<
    abstract new (...args: never[]) => unknown,
    QueueOptions[]
  >();

  /**
   * Queues resolved root module options for the next instantiation of `target`.
   * @param target - Concrete queue constructor being instantiated.
   * @param moduleOptions - Resolved `QueueModuleOptions` from `QueueCoreModule`.
   * @internal
   */
  static [QUEUE_OPTIONS_BINDER](
    target: abstract new (...args: never[]) => unknown,
    moduleOptions: QueueOptions,
  ): void {
    const pending = BaseQueue.pendingModuleOptions.get(target);
    if (pending) {
      pending.push(moduleOptions);
    } else {
      BaseQueue.pendingModuleOptions.set(target, [moduleOptions]);
    }
  }

  /** @internal */
  readonly [QUEUE_REF]: BullmqQueue;
  readonly opts: BullmqQueue["opts"] & QueueOptions;
  readonly name: string;
  readonly qualifiedName: string;
  /** @internal */
  [WORKER_REF]?: Worker;

  /** @returns The active worker for this queue. */
  get worker(): Worker {
    if (!this[WORKER_REF]) {
      throw new Error(
        "Worker is not initialized; call QueueManager.start() first.",
      );
    }
    return this[WORKER_REF];
  }
  /** @internal */
  [QUEUE_EVENTS_REF]?: BullmqQueueEvents;

  /** @internal */
  @Optional()
  @Inject(QUEUE_OPTIONS_BINDER)
  protected readonly [QUEUE_OPTIONS_BINDER]?: true;

  /**
   * Creates a named queue inheriting defaults from `QueueModuleOptions`.
   * @param options - Per-queue overrides for shared, producer and Worker options.
   */
  constructor(options: QueueOptions = {}) {
    const name = getQueueName(new.target);
    const pending = BaseQueue.pendingModuleOptions.get(new.target);
    const defaults = pending?.shift();
    if (pending?.length === 0) {
      BaseQueue.pendingModuleOptions.delete(new.target);
    }
    const merged = {
      ...defaults,
      ...options,
      connection: options.connection ?? defaults?.connection ?? {},
    };
    if (defaults?.defaultJobOptions) {
      merged.defaultJobOptions = {
        ...defaults.defaultJobOptions,
        ...options.defaultJobOptions,
      };
    }
    if (defaults?.settings) {
      merged.settings = { ...defaults.settings, ...options.settings };
    }
    const queue = new BullmqQueue(name, merged);
    this[QUEUE_REF] = queue;
    this.name = queue.name;
    this.qualifiedName = queue.qualifiedName;
    this.opts = queue.opts;
  }

  /** @returns A promise that resolves when the queue is ready. */
  waitUntilReady() {
    return this[QUEUE_REF].waitUntilReady();
  }

  /** @returns Whether processing is paused. */
  isPaused() {
    return this[QUEUE_REF].isPaused();
  }

  /** @returns A promise that resolves once processing is paused. */
  pause() {
    return this[QUEUE_REF].pause();
  }

  /** @returns A promise that resolves once processing resumes. */
  resume() {
    return this[QUEUE_REF].resume();
  }

  /**
   * @param id - Job identifier within this queue.
   * @returns The stored job, if present.
   */
  async getJob(id: string) {
    return exposeJob(await this[QUEUE_REF].getJob(id));
  }

  /**
   * @param types - Job states to include.
   * @param start - First result index.
   * @param end - Last result index.
   * @param asc - Return jobs in ascending order.
   * @returns Jobs matching the requested states and range.
   */
  async getJobs(
    types?: JobType | JobType[],
    start?: number,
    end?: number,
    asc?: boolean,
  ) {
    return (await this[QUEUE_REF].getJobs(types, start, end, asc)).map(
      exposeJob,
    );
  }

  /**
   * @param start - First result index.
   * @param end - Last result index.
   * @returns Delayed jobs within the range.
   */
  async getDelayed(start?: number, end?: number) {
    return (await this[QUEUE_REF].getDelayed(start, end)).map(exposeJob);
  }

  /**
   * @param start - First result index.
   * @param end - Last result index.
   * @param asc - Return schedulers in ascending order.
   * @returns Registered schedulers within the range.
   */
  getJobSchedulers(start?: number, end?: number, asc?: boolean) {
    return this[QUEUE_REF].getJobSchedulers(start, end, asc);
  }

  /**
   * @param id - Scheduler identifier within this queue.
   * @returns Whether a scheduler was removed.
   */
  removeJobScheduler(id: string) {
    return this[QUEUE_REF].removeJobScheduler(id);
  }

  /** @returns The event reader after QueueManager initializes; reading starts at application bootstrap. */
  get queueEvents(): BullmqQueueEvents {
    if (!this[QUEUE_EVENTS_REF]) {
      throw new Error(
        "Queue events are not initialized; initialize the application first.",
      );
    }
    return this[QUEUE_EVENTS_REF];
  }

  /** Closes the Redis connection during application shutdown. */
  async onApplicationShutdown(): Promise<void> {
    await this.close();
  }

  /** Closes the event reader and queue connection. */
  async close(): Promise<void> {
    try {
      await this[QUEUE_EVENTS_REF]?.close();
    } finally {
      this[QUEUE_EVENTS_REF] = undefined;
      await this[QUEUE_REF].close();
    }
  }
}
