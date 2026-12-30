import { type JobContext, Processor } from "@nest-boot/queue";

import { EmailJob } from "./jobs/email.job.js";

@Processor(EmailJob)
export class EmailProcessor {
  async process(job: JobContext<typeof EmailJob>) {
    console.log(`ACTIVE:${job.id}`);
    await new Promise((resolve) => setTimeout(resolve, job.payload.delay ?? 0));
    console.log(`DONE:${job.id}`);
    return "processed";
  }
}
