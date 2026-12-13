import { QueueModule } from "@nest-boot/queue";
import { ScheduleModule } from "@nest-boot/schedule";
import { Module } from "@nestjs/common";

import { PingJob } from "./jobs/ping.job.js";
import { PingProcessor } from "./other.processor.js";
import { OtherQueue } from "./other.queue.js";
import { PingCommand } from "./ping.command.js";
import { TasksService } from "./tasks.service.js";

@Module({
  imports: [
    QueueModule,
    ScheduleModule.forRootAsync({
      useFactory: () => ({
        concurrency: 3,
        prefix: process.env.SCHEDULE_TEST_PREFIX,
      }),
    }),
  ],
  providers: [PingJob, OtherQueue, PingProcessor, PingCommand, TasksService],
})
export class AppModule {}
