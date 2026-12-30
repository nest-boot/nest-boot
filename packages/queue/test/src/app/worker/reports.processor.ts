import { type JobContext, Processor } from "@nest-boot/queue";

import { ReportJob } from "./jobs/report.job.js";

@Processor(ReportJob)
export class ReportProcessor {
  async process(job: JobContext<typeof ReportJob>) {
    console.log(`ACTIVE:${job.id}`);
    await new Promise((resolve) => setTimeout(resolve, job.payload.delay ?? 0));
    console.log(`DONE:${job.id}`);
    return "processed";
  }
}
