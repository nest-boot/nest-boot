import { QueueManager, QueueModule } from "@nest-boot/queue";
import { Test } from "@nestjs/testing";

import { ScheduleModule } from "../../src/index.js";
import { ScheduleQueue } from "../../src/queues/schedule.queue.js";
import { createRedisFixture } from "../redis.fixture.js";

it("inherits the root concurrency when the schedule queue only overrides its lock duration", async () => {
  const redis = await createRedisFixture();
  try {
    const app = await Test.createTestingModule({
      imports: [
        QueueModule.forRoot({ ...redis.options, concurrency: 4 }),
        ScheduleModule.forRoot({ lockDuration: 45000 }),
      ],
    }).compile();
    try {
      await app.init();
      await app.get(QueueManager).start(["schedule"]);
      const { worker } = app.get(ScheduleQueue);
      expect(worker.concurrency).toBe(4);
      expect(worker.opts.lockDuration).toBe(45000);
    } finally {
      await app.close();
    }
  } finally {
    await redis.close();
  }
});
