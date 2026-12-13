import { type JobExecution, Processor } from "@nest-boot/queue";

import { ReportJob } from "./jobs/report.job.js";

@Processor(ReportJob)
export class ReportProcessor {
  async process(job: JobExecution<typeof ReportJob>) {
    console.log(`ACTIVE:${String(job.id)}`);
    await new Promise((resolve) => setTimeout(resolve, job.data.delay ?? 0));
    console.log(`DONE:${String(job.id)}`);
    return "processed";
  }
}
