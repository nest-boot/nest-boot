import { Inject, type OnApplicationShutdown, Optional } from "@nestjs/common";
import {
  Queue as BullmqQueue,
  type QueueEvents as BullmqQueueEvents,
  type Worker,
} from "bullmq";

import {
  QUEUE_EVENTS_REF,
  QUEUE_OPTIONS_BINDER,
  WORKER_REF,
} from "../queue.constants.js";
import type { QueueOptions } from "../types/queue-options.type.js";
import { getQueueName } from "../utils/get-queue-name.util.js";

/** Redis queue with inferred job contracts, constructor options and managed shutdown. */
export abstract class BaseQueue
  extends BullmqQueue
  implements OnApplicationShutdown
{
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

  declare opts: BullmqQueue["opts"] & QueueOptions;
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
    super(name, merged);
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
  override async close(): Promise<void> {
    try {
      await this[QUEUE_EVENTS_REF]?.close();
    } finally {
      this[QUEUE_EVENTS_REF] = undefined;
      await super.close();
    }
  }
}
