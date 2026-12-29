import { BaseQueue, Queue } from '@nest-boot/queue';

@Queue()
export class BulkQueue extends BaseQueue {
  constructor() {
    // Each item commits independently. Losing the worker lock must not
    // restart a live selection from the beginning, even with attempts: 1.
    super({
      maxStalledCount: 0,
      defaultJobOptions: {
        attempts: 1,
        removeOnComplete: { age: 86400 },
        removeOnFail: { age: 86400 },
      },
    });
  }
}
