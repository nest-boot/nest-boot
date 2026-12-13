import { type JobExecution, Processor } from "@nest-boot/queue";

import { EmailJob } from "./jobs/email.job.js";

@Processor(EmailJob)
export class EmailProcessor {
  async process(job: JobExecution<typeof EmailJob>) {
    console.log(`ACTIVE:${String(job.id)}`);
    await new Promise((resolve) => setTimeout(resolve, job.data.delay ?? 0));
    console.log(`DONE:${String(job.id)}`);
    return "processed";
  }
}
