import { type JobExecution, Processor } from "@nest-boot/queue";

import { PingJob } from "./jobs/ping.job.js";

@Processor(PingJob)
export class PingProcessor {
  async process(_job: JobExecution<typeof PingJob>): Promise<string> {
    await Promise.resolve();
    return "pong";
  }
}
