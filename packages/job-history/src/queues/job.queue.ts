import type { QueueOptions } from "@nest-boot/queue";
import { Queue } from "@nest-boot/queue";
import { BaseQueue } from "@nest-boot/queue";
import { Optional } from "@nestjs/common";

/** Built-in Redis queue for synchronizing and cleaning up Job records. */
@Queue()
export class JobQueue extends BaseQueue {
  constructor(@Optional() options: QueueOptions = {}) {
    super({
      ...options,
      defaultJobOptions: {
        attempts: 20,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: true,
        removeOnFail: 1000,
        ...options.defaultJobOptions,
      },
    });
  }
}
