import { BaseCommand, Command } from "@nest-boot/command";
import { Inject } from "@nestjs/common";

import { ReportJob } from "./jobs/report.job.js";

/** A normal application command that produces work without starting consumers. */
@Command({ paths: [["report", "enqueue"]] })
export class EnqueueReportCommand extends BaseCommand {
  constructor(@Inject(ReportJob) private readonly reportJob: ReportJob) {
    super();
  }

  async execute(): Promise<void> {
    const job = await this.reportJob.add({});
    this.context.stdout.write(`ENQUEUED:${String(job.id)}\n`);
  }
}
