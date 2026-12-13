import { BaseQueue, Queue } from "@nest-boot/queue";

@Queue("other")
export class OtherQueue extends BaseQueue {
  constructor() {
    super({ prefix: process.env.SCHEDULE_TEST_PREFIX });
  }
}
