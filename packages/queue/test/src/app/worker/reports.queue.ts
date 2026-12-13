import { BaseQueue, Queue } from "@nest-boot/queue";

@Queue("reports")
export class ReportsQueue extends BaseQueue {
  constructor() {
    super({ prefix: process.env.QUEUE_TEST_PREFIX });
  }
}
