import { BaseQueue, Queue } from "@nest-boot/queue";

@Queue("emails")
export class EmailsQueue extends BaseQueue {
  constructor() {
    super({ prefix: process.env.QUEUE_TEST_PREFIX });
  }
}
