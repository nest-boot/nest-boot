import { QueueModule } from "@nest-boot/queue";
import { Module } from "@nestjs/common";

import { EmailsProcessor } from "./emails.processor.js";
import { EmailsQueue } from "./emails.queue.js";
import { EnqueueReportCommand } from "./enqueue-report.command.js";
import { ReportsProcessor } from "./reports.processor.js";
import { ReportsQueue } from "./reports.queue.js";

@Module({
  imports: [QueueModule],
  providers: [
    ReportsQueue,
    EmailsQueue,
    ReportsProcessor,
    EmailsProcessor,
    EnqueueReportCommand,
  ],
  exports: [ReportsQueue, EmailsQueue],
})
export class WorkerModule {}
