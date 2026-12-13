import { QueueModule } from "@nest-boot/queue";
import { Module } from "@nestjs/common";

import { EmailProcessor } from "./emails.processor.js";
import { EmailsQueue } from "./emails.queue.js";
import { EnqueueReportCommand } from "./enqueue-report.command.js";
import { EmailJob } from "./jobs/email.job.js";
import { ReportJob } from "./jobs/report.job.js";
import { ReportProcessor } from "./reports.processor.js";
import { ReportsQueue } from "./reports.queue.js";

@Module({
  imports: [QueueModule],
  providers: [
    ReportJob,
    ReportsQueue,
    EmailJob,
    EmailsQueue,
    ReportProcessor,
    EmailProcessor,
    EnqueueReportCommand,
  ],
  exports: [ReportsQueue, EmailsQueue],
})
export class WorkerModule {}
