import {
  HealthCheckRegistry,
  type HealthIndicatorResult,
  HealthIndicatorService,
} from "@nest-boot/health-check";
import {
  Injectable,
  type OnApplicationBootstrap,
  Optional,
} from "@nestjs/common";

import { QueueManager } from "./queue.manager.js";
import { BaseQueue } from "./queues/base.queue.js";

/** Registers health checks for the application's existing BullMQ queues. */
@Injectable()
export class QueueHealthIndicator implements OnApplicationBootstrap {
  private readonly healthIndicator = new HealthIndicatorService();
  private readonly pendingReads = new WeakMap<BaseQueue, Promise<boolean>>();

  /**
   * Creates a queue health indicator without creating queues or Redis connections.
   * @param queueManager - Manager of validated queue instances
   * @param healthCheckRegistry - Optional application health check registry
   */
  constructor(
    private readonly queueManager: QueueManager,
    @Optional() private readonly healthCheckRegistry?: HealthCheckRegistry,
  ) {}

  /** Registers one check per queue instance after application modules initialize. */
  onApplicationBootstrap(): void {
    if (!this.healthCheckRegistry) {
      return;
    }
    for (const queue of this.queueManager.getQueues()) {
      this.healthCheckRegistry.register(() =>
        this.check(`queue.${queue.name}`, queue),
      );
    }
  }

  /**
   * Checks connection readiness and reads queue pause state within the timeout.
   * @param key - Unique indicator key
   * @param queue - Existing queue to check, including custom BaseQueue subclasses
   * @param timeout - Maximum check duration in milliseconds, defaults to 1000
   * @returns An up or down result; paused queues remain healthy
   */
  async check(
    key: string,
    queue: BaseQueue,
    timeout = 1000,
  ): Promise<HealthIndicatorResult> {
    return await this.healthIndicator
      .check(key)
      .attempt(async ({ signal }) => {
        if (queue.closing) {
          throw new Error("Queue is closing");
        }
        await queue.waitUntilReady();
        signal.throwIfAborted();
        if (queue.closing || queue.getBackend().connection.closing) {
          throw new Error("Queue connection is closing");
        }
        // Share commands that outlive a timeout instead of queueing more reads.
        let read = this.pendingReads.get(queue);
        if (!read) {
          read = queue
            .isPaused()
            .finally(() => this.pendingReads.delete(queue));
          this.pendingReads.set(queue, read);
        }
        return { paused: await read };
      })
      .withTimeout(timeout);
  }
}
